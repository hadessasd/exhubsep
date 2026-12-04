import { createFileRoute } from "@tanstack/react-router";
import { isDeliveryFileId, verifyFileToken } from "@/lib/core/file-token";
import { clientIp, errorResponse, HttpError, rateLimit } from "@/lib/server/http";

/**
 * Download a package file. Requires a signed-in user. Students must present a
 * short-lived signed token issued to their account for this file, AND have a
 * paid order for the file's package. Admins may download with a session only.
 * Missing, foreign, or unpaid files all return 404 so ids can't be probed.
 */
export const Route = createFileRoute("/api/delivery/file/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          rateLimit("file-dl", clientIp(request), 60);
          if (!isDeliveryFileId(params.id)) throw new HttpError(404, "File not found");
          const { requireRequestUser, isAdminEmail } = await import("@/lib/server/guard");
          const user = await requireRequestUser(request);
          const { getDeliveryFileMeta, getDeliveryFileData } = await import("@/lib/server/delivery");
          const meta = await getDeliveryFileMeta(params.id);
          if (!meta) throw new HttpError(404, "File not found");

          const admin = isAdminEmail(user.email);
          if (!admin) {
            const url = new URL(request.url);
            const { fileTokenSecret } = await import("@/lib/server/secrets");
            const secret = fileTokenSecret();
            const token = verifyFileToken(url.searchParams.get("t"), secret);
            if (!token || token.fileId !== meta.id || token.userId !== user.id) {
              throw new HttpError(404, "File not found");
            }
            const { paidTiersForUser } = await import("@/lib/server/orders");
            const tiers = await paidTiersForUser(user.id);
            if (!tiers.includes(meta.tier)) throw new HttpError(404, "File not found");
          }

          const data = await getDeliveryFileData(meta.id);
          if (!data) throw new HttpError(404, "File not found");
          const safeName = meta.fileName.replace(/["\\\r\n]/g, "_");
          return new Response(new Uint8Array(data), {
            status: 200,
            headers: {
              "content-type": meta.mime,
              "content-length": String(data.byteLength),
              "content-disposition": `attachment; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(meta.fileName)}`,
              "cache-control": "private, no-store",
              "x-content-type-options": "nosniff",
              "content-security-policy": "default-src 'none'; sandbox",
            },
          });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },
  },
});
