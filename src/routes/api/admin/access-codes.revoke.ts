import { createFileRoute } from "@tanstack/react-router";
import { assertSameOrigin, clientIp, errorResponse, HttpError, json, rateLimit } from "@/lib/server/http";

export const Route = createFileRoute("/api/admin/access-codes/revoke")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          assertSameOrigin(request);
          const { requireRequestAdmin } = await import("@/lib/server/guard");
          const admin = await requireRequestAdmin(request);
          rateLimit("admin-codes-revoke", admin.id, 60);
          const body = (await request.json().catch(() => null)) as { id?: string } | null;
          if (!body?.id) throw new HttpError(400, "Missing code id");
          const { revokeAccessCode } = await import("@/lib/server/access-codes");
          const row = await revokeAccessCode(body.id, admin.email ?? admin.id);
          if (!row) throw new HttpError(404, "Code not found");
          const { audit } = await import("@/lib/server/audit");
          await audit(admin, "access-code.revoke", row.id, { tier: row.tier, mask: row.mask }, clientIp(request));
          return json({ ok: true, code: row });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },
  },
});
