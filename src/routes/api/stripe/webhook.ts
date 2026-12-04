import { createFileRoute } from "@tanstack/react-router";
import { json } from "@/lib/server/http";

/**
 * Stripe webhook. Signature is ALWAYS verified with STRIPE_WEBHOOK_SECRET.
 * (Unsigned events are accepted only in local development with
 * ALLOW_UNSIGNED_STRIPE_WEBHOOKS=1 and NODE_ENV !== "production".)
 * Each event id is processed at most once (stripe_events), and order writes are
 * idempotent on the checkout session id.
 */
export const Route = createFileRoute("/api/stripe/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
        const allowUnsigned =
          process.env.NODE_ENV !== "production" && process.env.ALLOW_UNSIGNED_STRIPE_WEBHOOKS === "1";
        const body = await request.text();
        if (body.length > 512 * 1024) return json({ error: "Payload too large" }, 413);

        type Evt = { id: string; type: string; data: { object: Record<string, unknown> } };
        let event: Evt;
        try {
          if (secret) {
            const sig = request.headers.get("stripe-signature");
            if (!sig) return json({ error: "Missing signature" }, 400);
            const Stripe = (await import("stripe")).default;
            const stripe = new Stripe(process.env.STRIPE_SECRET_KEY?.trim() || "sk_unused_for_signature_check");
            event = stripe.webhooks.constructEvent(body, sig, secret) as unknown as Evt;
          } else if (allowUnsigned) {
            event = JSON.parse(body) as Evt;
          } else {
            console.error("[stripe webhook] STRIPE_WEBHOOK_SECRET is not set — rejecting event");
            return json({ error: "Webhook not configured" }, 503);
          }
        } catch {
          return json({ error: "Invalid signature" }, 400);
        }
        if (!event?.id || !event.type) return json({ error: "Bad event" }, 400);

        try {
          const { getSql } = await import("@/lib/db");
          const sql = await getSql();
          const seen = (await sql`SELECT id FROM stripe_events WHERE id = ${event.id} LIMIT 1`) as unknown[];
          if (seen.length) return json({ received: true, duplicate: true });

          const orders = await import("@/lib/server/orders");
          const obj = event.data.object;
          switch (event.type) {
            case "checkout.session.completed":
            case "checkout.session.async_payment_succeeded":
              await orders.recordCheckoutSession(obj as unknown as import("@/lib/server/orders").StripeSessionLike);
              break;
            case "checkout.session.async_payment_failed":
              await orders.setStatusBySession(String(obj.id), "failed");
              break;
            case "charge.refunded": {
              const pi = typeof obj.payment_intent === "string" ? obj.payment_intent : null;
              if (pi && obj.refunded === true) await orders.markRefundedByPaymentIntent(pi);
              break;
            }
            default:
              break; // ignore other event types
          }
          await sql`INSERT INTO stripe_events (id, type) VALUES (${event.id}, ${event.type}) ON CONFLICT (id) DO NOTHING`;
          return json({ received: true });
        } catch (err) {
          console.error("[stripe webhook] processing failed", err);
          // 500 → Stripe retries; processing is idempotent.
          return json({ error: "Processing failed" }, 500);
        }
      },
    },
  },
});
