import { createFileRoute } from "@tanstack/react-router";
import { assertSameOrigin, clientIp, errorResponse, rateLimit } from "@/lib/server/http";

/** Admin-only JSON export of every access code (plaintext, decrypted). */
export const Route = createFileRoute("/api/admin/access-codes.json")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          assertSameOrigin(request);
          const { requireRequestAdmin } = await import("@/lib/server/guard");
          const admin = await requireRequestAdmin(request);
          rateLimit("admin-codes-export", admin.id, 10, 10 * 60_000);
          const { exportAccessCodes } = await import("@/lib/server/access-codes");
          const codes = await exportAccessCodes();
          const { audit } = await import("@/lib/server/audit");
          await audit(admin, "access-code.export", "all", { count: codes.length }, clientIp(request));
          const body = JSON.stringify({ exportedAt: new Date().toISOString(), count: codes.length, codes }, null, 2);
          const stamp = new Date().toISOString().slice(0, 10);
          return new Response(body, {
            status: 200,
            headers: {
              "content-type": "application/json; charset=utf-8",
              "content-disposition": `attachment; filename="examhub-access-codes-${stamp}.json"`,
              "cache-control": "private, no-store",
              "x-content-type-options": "nosniff",
            },
          });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },
  },
});
