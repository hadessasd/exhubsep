import { createFileRoute } from "@tanstack/react-router";
import {
  deleteDeliveryAsset,
  listDeliveryAssets,
  replaceMacAppZip,
  upsertDeliveryAsset,
  DELIVERY_SCOPE_PRESETS,
  deliveryDownloadPath,
} from "@/lib/server/delivery";
import {
  listCatalogSections,
  sectionDeliveryPresets,
} from "@/lib/server/catalog-sections";
import {
  json,
  jsonError,
  requireAdminFromRequest,
} from "@/lib/server/whitelist";

export const Route = createFileRoute("/api/admin/delivery")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await requireAdminFromRequest(request);
          const [assets, sections] = await Promise.all([
            listDeliveryAssets(),
            listCatalogSections(),
          ]);
          return json({
            assets: assets.map((a) => ({
              ...a,
              downloadPath: a.hasFileBlob ? deliveryDownloadPath(a.id) : null,
            })),
            presets: [...DELIVERY_SCOPE_PRESETS, ...sectionDeliveryPresets(sections)],
            sections: sections.map((s) => ({ id: s.id, title: s.title })),
          });
        } catch (err) {
          return jsonError(err, 403);
        }
      },
      POST: async ({ request }) => {
        try {
          await requireAdminFromRequest(request);
          const url = new URL(request.url);
          if (url.searchParams.get("disk") === "1") {
            const bytes = Buffer.from(await request.arrayBuffer());
            await replaceMacAppZip(bytes);
            return json({ ok: true, bytes: bytes.length, fileName: "HiddenMac.zip" });
          }
          const body = (await request.json()) as {
            scopeKey?: string;
            label?: string;
            category?: string | null;
            tier?: string | null;
            os?: string | null;
            fileUrl?: string | null;
            externalUrl?: string | null;
            message?: string | null;
            steps?: string | null;
            instructions?: string | null;
            fileName?: string | null;
            fileMime?: string | null;
            fileData?: string | null;
            clearFileBlob?: boolean;
            deleteId?: string;
          };
          if (body.deleteId) {
            await deleteDeliveryAsset(body.deleteId);
            return json({ ok: true });
          }
          if (!body.scopeKey?.trim() || !body.label?.trim()) {
            return jsonError("scopeKey and label required", 400);
          }
          const asset = await upsertDeliveryAsset({
            scopeKey: body.scopeKey,
            label: body.label,
            category: body.category,
            tier: body.tier,
            os: body.os,
            fileUrl: body.fileUrl,
            externalUrl: body.externalUrl ?? body.fileUrl,
            message: body.message,
            steps: body.steps,
            instructions: body.instructions,
            fileName: body.fileName,
            fileMime: body.fileMime,
            fileData: body.fileData,
            clearFileBlob: body.clearFileBlob,
          });
          return json({
            ...asset,
            downloadPath: asset.hasFileBlob
              ? deliveryDownloadPath(asset.id)
              : null,
          });
        } catch (err) {
          return jsonError(err, 400);
        }
      },
    },
  },
});
