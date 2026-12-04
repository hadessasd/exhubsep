import { createFileRoute } from "@tanstack/react-router";
import { isTier } from "@/lib/core/payments";
import { cleanFileName, DELIVERY_MIME, mimeForFile } from "@/lib/core/validate";
import {
  assertSameOrigin,
  clientIp,
  errorResponse,
  HttpError,
  json,
  rateLimit,
  readBodyLimited,
} from "@/lib/server/http";

/** Admin upload of a study file: POST raw bytes, ?tier=pro&name=guide.pdf */
export const Route = createFileRoute("/api/admin/delivery-file")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          assertSameOrigin(request);
          const { requireRequestAdmin } = await import("@/lib/server/guard");
          const admin = await requireRequestAdmin(request);
          rateLimit("admin-upload", admin.id, 60);
          const url = new URL(request.url);
          const tier = url.searchParams.get("tier");
          if (!isTier(tier)) throw new HttpError(400, "Unknown package");
          const name = cleanFileName(url.searchParams.get("name"));
          const mime = mimeForFile(name, DELIVERY_MIME);
          if (!mime) {
            throw new HttpError(400, `Unsupported file type. Allowed: ${Object.keys(DELIVERY_MIME).join(", ")}`);
          }
          const { addDeliveryFile, MAX_DELIVERY_FILE_BYTES } = await import("@/lib/server/delivery");
          const data = await readBodyLimited(request, MAX_DELIVERY_FILE_BYTES);
          const file = await addDeliveryFile({ tier, fileName: name, mime, data });
          const { audit } = await import("@/lib/server/audit");
          await audit(admin, "delivery.file.add", tier, { file: name, bytes: data.byteLength }, clientIp(request));
          return json({ ok: true, file });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },
  },
});
