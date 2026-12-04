import { createFileRoute } from "@tanstack/react-router";
import { assertSameOrigin, clientIp, errorResponse, HttpError, json, rateLimit } from "@/lib/server/http";

/** Signed-in buyer redeems a one-time website access code for their account. */
export const Route = createFileRoute("/api/access-codes/redeem")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          assertSameOrigin(request);
          const { requireRequestUser } = await import("@/lib/server/guard");
          const user = await requireRequestUser(request);
          rateLimit("redeem", user.id, 5, 10 * 60_000);
          rateLimit("redeem-ip", clientIp(request), 15, 10 * 60_000);
          const body = (await request.json().catch(() => null)) as { code?: string } | null;
          if (!body?.code || typeof body.code !== "string") throw new HttpError(400, "Enter an access code");
          const { redeemAccessCode } = await import("@/lib/server/access-codes");
          const result = await redeemAccessCode(body.code, { id: user.id, email: user.email });
          return json({ ok: true, ...result });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },
  },
});
