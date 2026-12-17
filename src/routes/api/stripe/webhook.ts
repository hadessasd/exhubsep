import { createFileRoute } from "@tanstack/react-router";
import type Stripe from "stripe";
import {
  endSubscriptionAccess,
  ensureSubscriptionRecordFromStripe,
  extractChargeFromInvoice,
  extractIntervalFromSubscription,
  extractMetadataFromInvoice,
  extractPaymentIntentFromInvoice,
  extractPeriodEndFromInvoice,
  extractPeriodEndFromSubscription,
  extractSubscriptionIdFromInvoice,
  fulfillPaidStripeSession,
  isStripeSessionPaid,
  paymentForSubscription,
  publicSiteOrigin,
  recordPurchaseLog,
  renewSubscriptionAccess,
  type StripeSessionLike,
} from "@/lib/server/stripe-payments";

export const Route = createFileRoute("/api/stripe/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
        const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
        const body = await request.text();

        if (!secret) {
          return new Response(
            JSON.stringify({ error: "Stripe webhook is not configured" }),
            { status: 503, headers: { "content-type": "application/json" } },
          );
        }

        const StripeCtor = (await import("stripe")).default;
        const stripe: Stripe = new StripeCtor(
          apiKey || "sk_unused_for_signature_check",
        );

        let event: {
          type: string;
          data: { object: Record<string, unknown> };
        };

        try {
          const sig = request.headers.get("stripe-signature");
          if (!sig) {
            return new Response(JSON.stringify({ error: "Missing signature" }), {
              status: 400,
              headers: { "content-type": "application/json" },
            });
          }
          const constructed = stripe.webhooks.constructEvent(body, sig, secret);
          event = constructed as unknown as typeof event;
        } catch (sigErr) {
          const msg =
            sigErr instanceof Error ? sigErr.message : "Invalid webhook signature";
          console.error("[stripe webhook] signature error:", msg);
          return new Response(JSON.stringify({ error: msg }), {
            status: 400,
            headers: { "content-type": "application/json" },
          });
        }

        try {
          const origin = publicSiteOrigin(request);
          const liveStripe = apiKey ? stripe : null;

          if (
            event.type === "checkout.session.completed" ||
            event.type === "checkout.session.async_payment_succeeded"
          ) {
            let session = event.data.object as unknown as StripeSessionLike;

            const paid =
              event.type === "checkout.session.async_payment_succeeded" ||
              isStripeSessionPaid(session);

            if (paid && session.id) {
              // Expand full checkout session from Stripe so line_items, subscription, and charge are always available
              if (liveStripe) {
                try {
                  session = (await liveStripe.checkout.sessions.retrieve(
                    session.id,
                    {
                      expand: [
                        "line_items",
                        "line_items.data.price.product",
                        "payment_intent.latest_charge",
                        "subscription",
                      ],
                    },
                  )) as unknown as StripeSessionLike;
                } catch {
                  /* keep webhook payload */
                }
              }

              await fulfillPaidStripeSession({
                session,
                stripe: liveStripe,
                siteOrigin: origin,
              });
            }
          }

          if (
            event.type === "invoice.paid" ||
            event.type === "invoice.payment_succeeded"
          ) {
            const invoice = event.data.object as {
              id?: string;
              customer?: string | { id?: string } | null;
              customer_email?: string | null;
              amount_paid?: number | null;
              currency?: string | null;
              hosted_invoice_url?: string | null;
            };
            const sub = extractSubscriptionIdFromInvoice(invoice);
            const paymentIntent = extractPaymentIntentFromInvoice(invoice);
            const chargeId = extractChargeFromInvoice(invoice);
            const meta = extractMetadataFromInvoice(invoice);
            const customerId =
              typeof invoice.customer === "string"
                ? invoice.customer
                : invoice.customer?.id ?? null;

            if (invoice.id) {
              await recordPurchaseLog({
                kind: "invoice",
                stripeRef: invoice.id,
                invoiceId: invoice.id,
                paymentIntent,
                chargeId,
                subscriptionId: sub ?? null,
                customerId,
                customerEmail: invoice.customer_email ?? null,
                amountCents: invoice.amount_paid ?? 0,
                currency: invoice.currency ?? "usd",
                productKey: meta.product_key ?? null,
                productLabel: meta.product_label ?? null,
                receiptUrl: invoice.hosted_invoice_url ?? null,
                status: "paid",
              });
            }

            if (sub) {
              let periodEnd = extractPeriodEndFromInvoice(invoice);
              let interval: "week" | "month" | "year" | null =
                meta.billing_interval === "week" ||
                meta.billing_interval === "month" ||
                meta.billing_interval === "year"
                  ? meta.billing_interval
                  : null;
              let cancelAtPeriodEnd = false;

              if (liveStripe) {
                try {
                  const fullSub = await liveStripe.subscriptions.retrieve(sub, {
                    expand: ["items.data.price"],
                  });
                  periodEnd =
                    extractPeriodEndFromSubscription(fullSub) || periodEnd;
                  interval =
                    extractIntervalFromSubscription(fullSub) || interval;
                  cancelAtPeriodEnd = Boolean(fullSub.cancel_at_period_end);
                } catch {
                  /* keep invoice period */
                }
              }

              const existingPayment = await paymentForSubscription(sub);
              if (!existingPayment) {
                // Handles out-of-order invoice.paid before checkout.session.completed
                await ensureSubscriptionRecordFromStripe({
                  subscriptionId: sub,
                  stripe: liveStripe,
                  customerEmail: invoice.customer_email ?? null,
                  userId: meta.user_id ?? null,
                  productKey: meta.product_key ?? null,
                  productLabel: meta.product_label ?? null,
                  amountCents: invoice.amount_paid ?? 0,
                  currency: invoice.currency ?? "usd",
                  periodEnd,
                  subscriptionStatus: "active",
                  cancelAtPeriodEnd,
                  billingInterval: interval,
                });
              } else if (periodEnd) {
                await renewSubscriptionAccess({
                  subscriptionId: sub,
                  expiresAt: periodEnd,
                  subscriptionStatus: "active",
                  cancelAtPeriodEnd,
                  billingInterval: interval,
                });
              }
            }
          }

          if (event.type === "invoice.payment_failed") {
            const sub = extractSubscriptionIdFromInvoice(event.data.object);
            if (sub) {
              await endSubscriptionAccess({
                subscriptionId: sub,
                expiresAt: new Date().toISOString(),
                subscriptionStatus: "past_due",
                cancelAtPeriodEnd: false,
              });
            }
          }

          if (
            event.type === "customer.subscription.updated" ||
            event.type === "customer.subscription.deleted"
          ) {
            const sub = event.data.object as {
              id?: string;
              status?: string;
              cancel_at_period_end?: boolean;
              current_period_end?: number | null;
              cancel_at?: number | null;
              metadata?: Record<string, string> | null;
              items?: {
                data?: Array<{
                  current_period_end?: number | null;
                  price?: { recurring?: { interval?: string | null } | null } | null;
                }>;
              } | null;
            };
            if (sub.id) {
              const periodEnd = extractPeriodEndFromSubscription(sub);
              const interval = extractIntervalFromSubscription(sub);
              const status =
                event.type === "customer.subscription.deleted"
                  ? "canceled"
                  : sub.status || "active";
              const dead =
                event.type === "customer.subscription.deleted" ||
                status === "canceled" ||
                status === "unpaid" ||
                status === "past_due" ||
                status === "incomplete_expired";

              if (dead && !sub.cancel_at_period_end) {
                await endSubscriptionAccess({
                  subscriptionId: sub.id,
                  expiresAt: new Date().toISOString(),
                  subscriptionStatus: status,
                  cancelAtPeriodEnd: false,
                });
              } else if (sub.cancel_at_period_end) {
                await endSubscriptionAccess({
                  subscriptionId: sub.id,
                  expiresAt: periodEnd || new Date().toISOString(),
                  subscriptionStatus: status,
                  cancelAtPeriodEnd: true,
                });
              } else if (
                (status === "active" || status === "trialing") &&
                periodEnd
              ) {
                const existing = await paymentForSubscription(sub.id);
                if (!existing) {
                  await ensureSubscriptionRecordFromStripe({
                    subscriptionId: sub.id,
                    stripe: liveStripe,
                    periodEnd,
                    subscriptionStatus: status,
                    cancelAtPeriodEnd: false,
                    billingInterval: interval,
                  });
                } else {
                  await renewSubscriptionAccess({
                    subscriptionId: sub.id,
                    expiresAt: periodEnd,
                    subscriptionStatus: status,
                    cancelAtPeriodEnd: false,
                    billingInterval: interval,
                  });
                }
              }
            }
          }

          return new Response(JSON.stringify({ received: true }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Webhook processing error";
          console.error("[stripe webhook] handler error:", msg);
          return new Response(JSON.stringify({ error: msg }), {
            status: 500,
            headers: { "content-type": "application/json" },
          });
        }
      },
    },
  },
});
