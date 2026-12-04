import { createFileRoute } from "@tanstack/react-router";
import { cleanFileName, mimeForFile, VIDEO_MIME } from "@/lib/core/validate";
import {
  assertSameOrigin,
  clientIp,
  errorResponse,
  HttpError,
  json,
  rateLimit,
  readBodyLimited,
} from "@/lib/server/http";

/** Admin upload of the homepage demo video: POST raw bytes, ?name=demo.mp4 */
export const Route = createFileRoute("/api/admin/showcase-video")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          assertSameOrigin(request);
          const { requireRequestAdmin } = await import("@/lib/server/guard");
          const admin = await requireRequestAdmin(request);
          rateLimit("admin-video", admin.id, 20);
          const name = cleanFileName(new URL(request.url).searchParams.get("name"));
          const mime = mimeForFile(name, VIDEO_MIME);
          if (!mime) throw new HttpError(400, "Upload an .mp4, .webm, .m4v or .mov video");
          const { saveShowcaseFile, MAX_SHOWCASE_BYTES } = await import("@/lib/server/showcase");
          const data = await readBodyLimited(request, MAX_SHOWCASE_BYTES);
          await saveShowcaseFile({ fileName: name, mime, data });
          const { audit } = await import("@/lib/server/audit");
          await audit(admin, "showcase.file.upload", "home", { file: name, bytes: data.byteLength }, clientIp(request));
          return json({ ok: true });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },
  },
});
