import { createFileRoute } from "@tanstack/react-router";
import {
  HIDDENMAC_DRIVE_URL,
  ensureDefaultMacApp,
  getDeliveryAssetById,
  openDiskDelivery,
} from "@/lib/server/delivery";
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
          if (params.id === "universal-hiddenmac") {
            return new Response(null, {
              status: 302,
              headers: {
                location: HIDDENMAC_DRIVE_URL,
                "cache-control": "private, no-store",
              },
            });
          }
          let asset = await getDeliveryAssetById(params.id);
          if (!asset) {
            await ensureDefaultMacApp();
            asset = await getDeliveryAssetById(params.id);
          }
          const raw = (asset?.externalUrl || asset?.fileUrl || "").trim();
          if (asset?.fileData) {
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
          }
          const disk = await openDiskDelivery(raw);
          if (disk) {
            const headers = new Headers({
              "content-type": "application/zip",
              "content-length": String(disk.size),
              "cache-control": "private, no-store",
              "content-disposition": `attachment; filename="${disk.name}"`,
            });
            return new Response(disk.stream, { status: 200, headers });
          }
          if (/^https?:\/\//i.test(raw)) {
            return new Response(null, {
              status: 302,
              headers: {
                location: raw,
                "cache-control": "private, no-store",
              },
            });
          }
          // Valid grant fallback: always deliver the universal Google Drive build
          return new Response(null, {
            status: 302,
            headers: {
              location: HIDDENMAC_DRIVE_URL,
              "cache-control": "private, no-store",
            },
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Error";
          return new Response(msg, { status: 400 });
        }
      },
    },
  },
});
