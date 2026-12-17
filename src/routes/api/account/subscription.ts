import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth/server";
import { getSessionUser } from "@/lib/auth/verify.server";
import {
  cancelSubscriptionAtPeriodEnd,
  cancelSubscriptionImmediately,
  createBillingPortalUrl,
  listPurchasesForUser,
  listSubscriptionsForUser,
  publicSiteOrigin,
  resumeSubscription,
} from "@/lib/server/stripe-payments";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

async function resolveUser(
  request: Request,
): Promise<{ id: string; email: string | null } | null> {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (session?.user) {
      return {
        id: session.user.id,
        email: session.user.email ?? null,
      };
    }
  } catch {
    /* fallback below */
  }
  return getSessionUser();
}

export const Route = createFileRoute("/api/account/subscription")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const user = await resolveUser(request);
        if (!user?.email) return json({ error: "Sign in required" }, 401);
        const url = new URL(request.url);
        const skipSync = url.searchParams.get("sync") === "0";
        const [subscriptions, purchases] = await Promise.all([
          listSubscriptionsForUser({
            userId: user.id,
            email: user.email,
            syncStripe: !skipSync,
          }),
          listPurchasesForUser({
            userId: user.id,
            email: user.email,
            syncStripe: false,
          }),
        ]);
        return json({
          ok: true,
          email: user.email,
          subscriptions,
          purchases,
        });
      },
      POST: async ({ request }) => {
        const user = await resolveUser(request);
        if (!user?.email) return json({ error: "Sign in required" }, 401);
        const body = (await request.json().catch(() => null)) as {
          action?: "cancel" | "cancel_now" | "resume" | "portal";
          subscriptionId?: string;
        } | null;

        const action = body?.action || "cancel";

        if (action === "portal") {
          try {
            const origin = publicSiteOrigin(request);
            const url = await createBillingPortalUrl({
              email: user.email,
              returnUrl: `${origin}/account`,
            });
            return json({ ok: true, url });
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : "Could not open billing portal";
            return json({ error: msg }, 400);
          }
        }

        const subscriptionId = body?.subscriptionId?.trim() || "";
        if (!subscriptionId) {
          return json({ error: "subscriptionId required" }, 400);
        }

        try {
          if (action === "cancel_now") {
            const result = await cancelSubscriptionImmediately({
              userId: user.id,
              email: user.email,
              subscriptionId,
            });
            return json({ ok: true, action: "cancel_now", ...result });
          }
          if (action === "resume") {
            const result = await resumeSubscription({
              userId: user.id,
              email: user.email,
              subscriptionId,
            });
            return json({ ok: true, action: "resume", ...result });
          }
          const result = await cancelSubscriptionAtPeriodEnd({
            userId: user.id,
            email: user.email,
            subscriptionId,
          });
          return json({ ok: true, action: "cancel", ...result });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Subscription update failed";
          return json({ error: msg }, 400);
        }
      },
    },
  },
});
