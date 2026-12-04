import { createFileRoute } from "@tanstack/react-router";
import { getDeliveryAssetById } from "@/lib/server/delivery";
import { verifyDeliveryGrant } from "@/lib/server/delivery-grant";
import { requireAdminFromRequest } from "@/lib/server/whitelist";

async function isAdminRequest(request: Request): Promise<boolean> {
  try {
    await requireAdminFromRequest(request);
    return true;
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/delivery/file/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        try {
          const url = new URL(request.url);
          const allowed =
            (await isAdminRequest(request)) ||
            verifyDeliveryGrant(params.id, url.searchParams.get("grant"));
          if (!allowed) {
            return new Response("Forbidden", { status: 403 });
          }
          const asset = await getDeliveryAssetById(params.id);
          if (!asset?.fileData) {
            return new Response("File not found", { status: 404 });
          }
          const buf = Buffer.from(asset.fileData, "base64");
          const headers = new Headers({
            "content-type": asset.fileMime || "application/octet-stream",
            "content-length": String(buf.length),
            "cache-control": "private, no-store",
          });
          if (asset.fileName) {
            const safeName = asset.fileName.replace(/["\r\n]/g, "");
            headers.set(
              "content-disposition",
              `attachment; filename="${safeName}"`,
            );
          }
          return new Response(buf, { status: 200, headers });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Error";
          return new Response(msg, { status: 400 });
        }
      },
    },
  },
});
