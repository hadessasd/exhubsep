import { createFileRoute } from "@tanstack/react-router";
import { isTier } from "@/lib/core/payments";
import { assertSameOrigin, clientIp, errorResponse, HttpError, json, rateLimit } from "@/lib/server/http";

/** Admin access-code list (GET) and generate (POST). Never returns plaintext except on generate. */
export const Route = createFileRoute("/api/admin/access-codes")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const { requireRequestAdmin } = await import("@/lib/server/guard");
          await requireRequestAdmin(request);
          const url = new URL(request.url);
          const { listAccessCodes } = await import("@/lib/server/access-codes");
          const codes = await listAccessCodes({
            q: url.searchParams.get("q") ?? undefined,
            status: url.searchParams.get("status") ?? undefined,
            tier: url.searchParams.get("tier") ?? undefined,
          });
          return json({ codes });
        } catch (err) {
          return errorResponse(err);
        }
      },
      POST: async ({ request }) => {
        try {
          assertSameOrigin(request);
          const { requireRequestAdmin } = await import("@/lib/server/guard");
          const admin = await requireRequestAdmin(request);
          rateLimit("admin-codes-gen", admin.id, 10, 10 * 60_000);
          const body = (await request.json().catch(() => null)) as { tier?: string; count?: number } | null;
          if (!body || !isTier(body.tier)) throw new HttpError(400, "Pick a package");
          const { generateBatch } = await import("@/lib/server/access-codes");
          const result = await generateBatch(body.tier, Number(body.count ?? 0), admin.email ?? admin.id);
          const { audit } = await import("@/lib/server/audit");
          await audit(admin, "access-code.generate", body.tier, { count: result.codes.length, batchId: result.batchId }, clientIp(request));
          return json({ ok: true, ...result });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },
  },
});
