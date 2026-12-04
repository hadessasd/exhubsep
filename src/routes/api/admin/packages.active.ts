import { createFileRoute } from "@tanstack/react-router";
import { isTier } from "@/lib/core/payments";
import { assertSameOrigin, clientIp, errorResponse, HttpError, json, rateLimit } from "@/lib/server/http";

/** Admin: hide or restore a package (soft). */
export const Route = createFileRoute("/api/admin/packages/active")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          assertSameOrigin(request);
          const { requireRequestAdmin } = await import("@/lib/server/guard");
          const admin = await requireRequestAdmin(request);
          rateLimit("admin-packages-active", admin.id, 30);
          const body = (await request.json().catch(() => null)) as { tier?: string; active?: boolean } | null;
          if (!body || !isTier(body.tier) || typeof body.active !== "boolean") {
            throw new HttpError(400, "Pick a package and whether it should be visible");
          }
          const { setPackageActive } = await import("@/lib/server/packages");
          const pkg = await setPackageActive(body.tier, body.active, admin.email ?? admin.id);
          const { audit } = await import("@/lib/server/audit");
          await audit(
            admin,
            body.active ? "package.restore" : "package.hide",
            pkg.tier,
            { active: pkg.active },
            clientIp(request),
          );
          return json({ ok: true, package: pkg });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },
  },
});
