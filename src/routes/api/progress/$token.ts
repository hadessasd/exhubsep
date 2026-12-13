import { createFileRoute } from "@tanstack/react-router";
import { getProjectByToken } from "@/lib/server/delivery";
import { sealBuyerFileUrl } from "@/lib/server/delivery-grant";
import { json, jsonError } from "@/lib/server/whitelist";

export const Route = createFileRoute("/api/progress/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const project = await getProjectByToken(params.token);
          if (!project) return jsonError("Tracking link not found", 404);
          const ready =
            project.progress >= 100 || project.status === "ready";
          return json({
            kind: project.kind,
            title: project.title,
            progress: project.progress,
            status: project.status,
            notes: project.notes,
            adminMessage: project.adminMessage,
            deliveryUrl: ready ? sealBuyerFileUrl(project.deliveryUrl) : null,
            createdAt: project.createdAt,
            updatedAt: project.updatedAt,
          });
        } catch (err) {
          return jsonError(err, 400);
        }
      },
    },
  },
});
