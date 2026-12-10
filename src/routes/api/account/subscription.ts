import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser } from "@/lib/auth/verify.server";
import {
  cancelSubscriptionAtPeriodEnd,
  listSubscriptionsForEmail,
} from "@/lib/server/stripe-payments";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/account/subscription")({
  server: {
    handlers: {
      GET: async () => {
        const user = await getSessionUser();
        if (!user?.email) return json({ error: "Sign in required" }, 401);
        const subscriptions = await listSubscriptionsForEmail(user.email);
        return json({ ok: true, email: user.email, subscriptions });
      },
      POST: async ({ request }) => {
        const user = await getSessionUser();
        if (!user?.email) return json({ error: "Sign in required" }, 401);
        const body = (await request.json().catch(() => null)) as {
          subscriptionId?: string;
        } | null;
        const subscriptionId = body?.subscriptionId?.trim() || "";
        if (!subscriptionId) return json({ error: "subscriptionId required" }, 400);
        try {
          const result = await cancelSubscriptionAtPeriodEnd({
            email: user.email,
            subscriptionId,
          });
          return json({ ok: true, ...result });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Could not cancel";
          return json({ error: msg }, 400);
        }
      },
    },
  },
});
