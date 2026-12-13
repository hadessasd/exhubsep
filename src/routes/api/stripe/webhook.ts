import { createFileRoute } from "@tanstack/react-router";
import {
  classifyProductKey,
  endSubscriptionAccess,
  grantWeeklyProctorAccess,
  isStripeSessionPaid,
  isWeeklyProctorCheckout,
  paymentForSubscription,
  recordPurchaseLog,
  renewSubscriptionAccess,
  resolveProductFromStripeSession,
  upsertPaidSession,
  type StripeSessionLike,
} from "@/lib/server/stripe-payments";
import { attachSalePayment, markSaleDelivered } from "@/lib/server/sale-records";
import {
  HIDDENMAC_DRIVE_URL,
  createServiceProject,
  getProjectBySession,
} from "@/lib/server/delivery";
import { attachServiceToken } from "@/lib/server/stripe-payments";
import {
  issuePurchaseAuthKey,
  whitelistCategoryFromProductKey,
} from "@/lib/server/whitelist";
import {
  getProductBilling,
  recurringAccessUntil,
} from "@/lib/server/payment-links";
import { getCatalogPackage } from "@/lib/server/catalog-sections";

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

          if (
            event.type === "checkout.session.completed" ||
            event.type === "checkout.session.async_payment_succeeded"
          ) {
            let session = event.data.object as unknown as StripeSessionLike;

            const paid =
              event.type === "checkout.session.async_payment_succeeded" ||
              isStripeSessionPaid(session);
            if (paid && session.id) {
              // If client_reference_id/metadata are missing, expand line_items from Stripe API
              if (
                apiKey &&
                !session.client_reference_id &&
                !session.metadata?.product_key
              ) {
                try {
                  session = (await stripe.checkout.sessions.retrieve(session.id, {
                    expand: [
                      "line_items",
                      "line_items.data.price.product",
                      "payment_intent.latest_charge",
                    ],
                  })) as unknown as StripeSessionLike;
                } catch {
                  /* keep webhook payload */
                }
              }

              const piObj =
                session.payment_intent && typeof session.payment_intent === "object"
                  ? session.payment_intent
                  : null;
              const pi =
                typeof session.payment_intent === "string"
                  ? session.payment_intent
                  : piObj?.id ?? null;
              const resolved = resolveProductFromStripeSession(session);
              let productKey = resolved.productKey;
              const subscriptionId =
                typeof session.subscription === "string"
                  ? session.subscription
                  : session.subscription?.id ?? null;
              const weekly = isWeeklyProctorCheckout({
                productKey,
                amountCents: session.amount_subtotal ?? session.amount_total,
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
              let chargeId: string | null =
                typeof piObj?.latest_charge === "string"
                  ? piObj.latest_charge
                  : piObj?.latest_charge?.id ?? null;
              let receiptUrl: string | null =
                piObj?.latest_charge && typeof piObj.latest_charge === "object"
                  ? piObj.latest_charge.receipt_url ?? null
                  : null;
              if (!chargeId && pi && apiKey) {
                try {
                  const intent = await stripe.paymentIntents.retrieve(pi, {
                    expand: ["latest_charge"],
                  });
                  const charge = intent.latest_charge;
                  chargeId = typeof charge === "string" ? charge : charge?.id ?? null;
                  receiptUrl =
                    charge && typeof charge === "object"
                      ? (charge as { receipt_url?: string | null }).receipt_url ?? null
                      : null;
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
                  : resolved.productLabel ?? null,
                customerEmail:
                  session.customer_details?.email ||
                  session.customer_email ||
                  null,
                subscriptionId,
                chargeId,
                customerId,
                invoiceId,
                receiptUrl,
                meta: {
                  mode: session.mode,
                  subscriptionId,
                  chargeId,
                  invoiceId,
                  customerId,
                  metadata: session.metadata,
                },
              });
              await attachSalePayment({
                saleId: resolved.saleId,
                sessionId: session.id,
                productKey,
                productName: weekly
                  ? "Universal Proctor Weekly (HiddenMac)"
                  : resolved.productLabel ?? productKey,
                paymentIntent: pi,
                chargeId,
                stripeInvoiceId: invoiceId,
                subscriptionId,
                customerId,
                customerEmail:
                  session.customer_details?.email ||
                  session.customer_email ||
                  null,
                customerName: session.customer_details?.name ?? null,
                geoCountry: session.customer_details?.address?.country ?? null,
                geoRegion: session.customer_details?.address?.state ?? null,
                geoCity: session.customer_details?.address?.city ?? null,
                currency: session.currency ?? "usd",
                paymentMethod:
                  session.mode === "subscription" ? "stripe_recurring" : "stripe",
                amountCents: session.amount_total ?? 0,
              });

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

              if (weekly) {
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
                await markSaleDelivered({
                  saleId: resolved.saleId,
                  sessionId: session.id,
                  summary:
                    "Weekly proctor recurring access activated. Auth key issued and HiddenMac universal package ready for download.",
                  deliveredUrl: HIDDENMAC_DRIVE_URL,
                });
              } else {
                // Idempotently pre-issue auth keys for resolved software purchases on webhook
                // (bare tier `standard|pro|premium` waits for exam pick on /activate).
                const cls = classifyProductKey(productKey);
                const isBareTier = ["standard", "pro", "premium", "unknown"].includes(
                  productKey.toLowerCase(),
                );
                if (cls.flow === "progress") {
                  try {
                    const existingProject = await getProjectBySession(session.id);
                    if (!existingProject) {
                      const kind =
                        cls.kind === "internship" ? "internship" : "research";
                      const contactVal =
                        session.metadata?.contact_info ||
                        session.customer_details?.email ||
                        session.customer_email ||
                        "stripe-buyer";
                      const project = await createServiceProject({
                        kind,
                        stripeSessionId: session.id,
                        contactMethod: session.metadata?.contact_info
                          ? "direct"
                          : "email",
                        contactValue: contactVal,
                        title: `${kind === "internship" ? "Internship" : "Research"} · ${
                          session.customer_details?.name ||
                          session.customer_details?.email ||
                          "buyer"
                        }`,
                        notes: session.metadata?.service_summary || undefined,
                      });
                      await attachServiceToken(session.id, project.publicToken);
                      await markSaleDelivered({
                        saleId: resolved.saleId,
                        sessionId: session.id,
                        summary: `Live ${kind} tracking portal created and ready.`,
                        trackingToken: project.publicToken,
                        deliveredUrl: `/progress/${project.publicToken}`,
                      });
                    }
                  } catch (projErr) {
                    console.error(
                      "[stripe webhook] auto-create service project failed:",
                      projErr instanceof Error ? projErr.message : projErr,
                    );
                  }
                } else if (!isBareTier) {
                  try {
                    const custom = await getCatalogPackage(productKey);
                    const category = custom
                      ? custom.sectionId
                      : whitelistCategoryFromProductKey(productKey);
                    const billing = custom
                      ? {
                          billingMode: custom.billingMode,
                          billingInterval: custom.billingInterval,
                        }
                      : await getProductBilling(productKey);
                    const isRecurring =
                      billing.billingMode === "recurring" ||
                      session.mode === "subscription";
                    const expiresAt = isRecurring
                      ? periodEnd || recurringAccessUntil(billing.billingInterval)
                      : null;
                    const issued = await issuePurchaseAuthKey({
                      productKey: category,
                      stripeSessionId: session.id,
                      keyName: `${category.toUpperCase()}${cls.tier ? ` ${cls.tier}` : ""} · paid auth code`,
                      note: `Stripe webhook · product ${productKey} · category ${category}`,
                      expiresAt,
                      billingMode: isRecurring ? "recurring" : "one_time",
                      stripeSubscriptionId: subscriptionId,
                    });
                    await markSaleDelivered({
                      saleId: resolved.saleId,
                      sessionId: session.id,
                      summary:
                        "Active auth key issued and HiddenMac universal download unlocked.",
                      deliveredUrl: HIDDENMAC_DRIVE_URL,
                      issuedKeyId: issued.row.id,
                    });
                  } catch (issueErr) {
                    console.error(
                      "[stripe webhook] pre-issue auth key failed:",
                      issueErr instanceof Error ? issueErr.message : issueErr,
                    );
                  }
                }
              }
            }
          }

          if (
            event.type === "invoice.paid" ||
            event.type === "invoice.payment_succeeded"
          ) {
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
