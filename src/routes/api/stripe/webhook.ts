import { createFileRoute } from "@tanstack/react-router";
import {
  endSubscriptionAccess,
  grantWeeklyProctorAccess,
  isWeeklyProctorCheckout,
  paymentForSubscription,
  recordPurchaseLog,
  renewSubscriptionAccess,
  upsertPaidSession,
} from "@/lib/server/stripe-payments";
import { attachSalePayment, splitClientRef } from "@/lib/server/sale-records";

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

        try {
          let event: {
            type: string;
            data: { object: Record<string, unknown> };
          };

          const Stripe = (await import("stripe")).default;
          const stripe = new Stripe(apiKey || "sk_unused_for_signature_check");
          const sig = request.headers.get("stripe-signature");
          if (!sig) {
            return new Response(JSON.stringify({ error: "Missing signature" }), {
              status: 400,
              headers: { "content-type": "application/json" },
            });
          }
          const constructed = stripe.webhooks.constructEvent(body, sig, secret);
          event = constructed as unknown as typeof event;

          if (event.type === "checkout.session.completed") {
            const session = event.data.object as {
              id: string;
              payment_status?: string;
              status?: string;
              amount_total?: number | null;
              currency?: string | null;
              client_reference_id?: string | null;
              payment_intent?: string | { id: string } | null;
              customer_details?: { email?: string | null } | null;
              customer_email?: string | null;
              metadata?: Record<string, string> | null;
              mode?: string;
              subscription?: string | { id?: string } | null;
              customer?: string | { id?: string } | null;
              invoice?: string | { id?: string } | null;
            };

            const paid =
              session.payment_status === "paid" ||
              session.status === "complete";
            if (paid && session.id) {
              const pi =
                typeof session.payment_intent === "string"
                  ? session.payment_intent
                  : session.payment_intent?.id ?? null;
              const productRef =
                session.client_reference_id ||
                session.metadata?.product_key ||
                undefined;
              const parsed = splitClientRef(productRef);
              let productKey = parsed.productKey || undefined;
              const subscriptionId =
                typeof session.subscription === "string"
                  ? session.subscription
                  : session.subscription?.id ?? null;
              const weekly = isWeeklyProctorCheckout({
                productKey,
                amountCents: session.amount_total,
                mode: session.mode,
              });
              if (weekly) productKey = "proctor-universal-proctor-bypass";
              const customerId =
                typeof session.customer === "string"
                  ? session.customer
                  : session.customer?.id ?? null;
              const invoiceId =
                typeof session.invoice === "string"
                  ? session.invoice
                  : session.invoice?.id ?? null;
              let chargeId: string | null = null;
              if (pi && apiKey) {
                try {
                  const intent = await stripe.paymentIntents.retrieve(pi);
                  const charge = intent.latest_charge;
                  chargeId = typeof charge === "string" ? charge : charge?.id ?? null;
                } catch {
                  chargeId = null;
                }
              }
              await upsertPaidSession({
                sessionId: session.id,
                paymentIntent: pi,
                amountCents: session.amount_total ?? 0,
                currency: session.currency ?? "usd",
                productKey,
                productLabel: weekly
                  ? "Proctor weekly"
                  : session.metadata?.product_label ?? null,
                customerEmail:
                  session.customer_details?.email ||
                  session.customer_email ||
                  null,
                subscriptionId,
                chargeId,
                customerId,
                invoiceId,
                meta: {
                  mode: session.mode,
                  subscriptionId,
                  chargeId,
                  invoiceId,
                  customerId,
                  metadata: session.metadata,
                },
              });
              if (parsed.saleId) {
                await attachSalePayment({
                  saleId: parsed.saleId,
                  sessionId: session.id,
                  paymentIntent: pi,
                  chargeId,
                  stripeInvoiceId: invoiceId,
                  subscriptionId,
                  customerId,
                  customerEmail:
                    session.customer_details?.email ||
                    session.customer_email ||
                    null,
                  amountCents: session.amount_total ?? 0,
                });
              }
              if (weekly) {
                let periodEnd: string | null = null;
                if (subscriptionId && apiKey) {
                  try {
                    const sub = await stripe.subscriptions.retrieve(subscriptionId);
                    const end = (sub as { current_period_end?: number | null })
                      .current_period_end;
                    if (end) periodEnd = new Date(end * 1000).toISOString();
                  } catch {
                    periodEnd = null;
                  }
                }
                await grantWeeklyProctorAccess({
                  sessionId: session.id,
                  subscriptionId,
                  expiresAt: periodEnd,
                });
                if (subscriptionId && periodEnd) {
                  await renewSubscriptionAccess({
                    subscriptionId,
                    expiresAt: periodEnd,
                  });
                }
              }
            }
          }

          if (event.type === "invoice.paid") {
            const invoice = event.data.object as {
              id?: string;
              subscription?: string | { id?: string } | null;
              period_end?: number | null;
              lines?: { data?: Array<{ period?: { end?: number } }> };
              charge?: string | { id?: string } | null;
              payment_intent?: string | { id?: string } | null;
              customer?: string | { id?: string } | null;
              customer_email?: string | null;
              amount_paid?: number | null;
              currency?: string | null;
              hosted_invoice_url?: string | null;
              metadata?: Record<string, string> | null;
            };
            const sub =
              typeof invoice.subscription === "string"
                ? invoice.subscription
                : invoice.subscription?.id;
            const paymentIntent =
              typeof invoice.payment_intent === "string"
                ? invoice.payment_intent
                : invoice.payment_intent?.id ?? null;
            const chargeId =
              typeof invoice.charge === "string"
                ? invoice.charge
                : invoice.charge?.id ?? null;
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
                productKey: invoice.metadata?.product_key ?? null,
                productLabel: invoice.metadata?.product_label ?? null,
                receiptUrl: invoice.hosted_invoice_url ?? null,
                status: "paid",
              });
            }
            let end = 0;
            for (const line of invoice.lines?.data ?? []) {
              if (line.period?.end && line.period.end > end) end = line.period.end;
            }
            if (!end && invoice.period_end) end = invoice.period_end;
            if (sub && end) {
              const periodEnd = new Date(end * 1000).toISOString();
              const payment = await paymentForSubscription(sub);
              if (
                payment &&
                isWeeklyProctorCheckout({
                  productKey: payment.productKey,
                  amountCents: payment.amountCents,
                  mode: "subscription",
                })
              ) {
                await grantWeeklyProctorAccess({
                  sessionId: payment.sessionId,
                  subscriptionId: sub,
                  expiresAt: periodEnd,
                });
              }
              await renewSubscriptionAccess({
                subscriptionId: sub,
                expiresAt: periodEnd,
              });
            }
          }

          if (event.type === "invoice.payment_failed") {
            const invoice = event.data.object as {
              subscription?: string | { id?: string } | null;
            };
            const sub =
              typeof invoice.subscription === "string"
                ? invoice.subscription
                : invoice.subscription?.id;
            if (sub) {
              await endSubscriptionAccess({
                subscriptionId: sub,
                expiresAt: new Date().toISOString(),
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
            };
            if (sub.id) {
              const periodEnd = sub.current_period_end
                ? new Date(sub.current_period_end * 1000).toISOString()
                : null;
              const dead =
                event.type === "customer.subscription.deleted" ||
                sub.status === "canceled" ||
                sub.status === "unpaid" ||
                sub.status === "past_due" ||
                sub.status === "incomplete_expired";
              if (dead && !sub.cancel_at_period_end) {
                await endSubscriptionAccess({
                  subscriptionId: sub.id,
                  expiresAt: new Date().toISOString(),
                });
              } else if (sub.cancel_at_period_end && periodEnd) {
                await endSubscriptionAccess({
                  subscriptionId: sub.id,
                  expiresAt: periodEnd,
                });
              } else if (sub.status === "active" && periodEnd) {
                await renewSubscriptionAccess({
                  subscriptionId: sub.id,
                  expiresAt: periodEnd,
                });
              }
            }
          }

          return new Response(JSON.stringify({ received: true }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Webhook error";
          console.error("[stripe webhook]", msg);
          return new Response(JSON.stringify({ error: msg }), {
            status: 400,
            headers: { "content-type": "application/json" },
          });
        }
      },
    },
  },
});
