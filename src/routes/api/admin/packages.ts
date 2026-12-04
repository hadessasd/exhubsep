import { createFileRoute } from "@tanstack/react-router";
import { assertSameOrigin, clientIp, errorResponse, HttpError, json, rateLimit } from "@/lib/server/http";

/** Admin package catalog: GET lists, POST saves one package. Session-checked. */
export const Route = createFileRoute("/api/admin/packages")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const { requireRequestAdmin } = await import("@/lib/server/guard");
          await requireRequestAdmin(request);
          const { listAdminPackages } = await import("@/lib/server/packages");
          return json({ packages: await listAdminPackages() });
        } catch (err) {
          return errorResponse(err);
        }
      },
      POST: async ({ request }) => {
        try {
          assertSameOrigin(request);
          const { requireRequestAdmin } = await import("@/lib/server/guard");
          const admin = await requireRequestAdmin(request);
          rateLimit("admin-packages", admin.id, 30);
          const body = await request.json().catch(() => null);
          if (!body || typeof body !== "object") throw new HttpError(400, "Invalid body");
          const { savePackage } = await import("@/lib/server/packages");
          const pkg = await savePackage(body, admin.email ?? admin.id);
          const { audit } = await import("@/lib/server/audit");
          await audit(
            admin,
            "package.save",
            pkg.tier,
            { priceCents: pkg.priceCents, name: pkg.name },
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
