import { createFileRoute } from "@tanstack/react-router";
import { buildClientReferenceId, isTier } from "@/lib/core/payments";
import { clientIp, errorResponse, HttpError, rateLimit } from "@/lib/server/http";

/**
 * Buy button target: redirects to the tier's Stripe Payment Link, tagging the
 * checkout with the signed-in account (client_reference_id) and prefilling the
 * account email. The tier itself is decided later from the amount Stripe
 * actually charged, so tampering with this URL can't buy a higher package.
 */
export const Route = createFileRoute("/api/checkout/$tier")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          rateLimit("checkout", clientIp(request), 30);
          const tier = params.tier.replace(/^sat-/, "");
          if (!isTier(tier)) throw new HttpError(404, "Unknown package");
          const { getRequestUser } = await import("@/lib/server/guard");
          const user = await getRequestUser(request).catch(() => null);
          const { paymentLinkFor } = await import("@/lib/server/packages");
          const link = await paymentLinkFor(tier);
          const url = new URL(link);
          url.searchParams.set("client_reference_id", buildClientReferenceId(tier, user?.id));
          if (user?.email) url.searchParams.set("prefilled_email", user.email);
          return new Response(null, {
            status: 303,
            headers: { location: url.toString(), "cache-control": "no-store" },
          });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },
  },
});
