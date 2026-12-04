import { createFileRoute } from "@tanstack/react-router";
import { parseRange } from "@/lib/core/http-range";

/**
 * Public playback of the homepage demo video with proper Range / 206 support
 * (Safari and iOS refuse to play <video> sources that ignore Range requests —
 * one reason the old showcase appeared empty).
 */
export const Route = createFileRoute("/api/showcase-video/file")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { parseShowcaseSlot } = await import("@/lib/core/showcase-slot");
        const slot = parseShowcaseSlot(new URL(request.url).searchParams.get("slot"));
        const { getShowcaseFileMeta, readShowcaseBytes } = await import("@/lib/server/showcase");
        const meta = await getShowcaseFileMeta(slot);
        if (!meta || !meta.size) return new Response("No video", { status: 404 });
        const base = {
          "content-type": meta.mime,
          "accept-ranges": "bytes",
          "cache-control": "public, max-age=3600",
          etag: `"${Buffer.from(meta.updatedAt).toString("base64url")}"`,
          "x-content-type-options": "nosniff",
        };
        const range = parseRange(request.headers.get("range"), meta.size);
        if (range === "unsatisfiable") {
          return new Response(null, { status: 416, headers: { ...base, "content-range": `bytes */${meta.size}` } });
        }
        if (range) {
          // cap each chunk at 4 MB so a single request never loads the whole file
          const end = Math.min(range.end, range.start + 4 * 1024 * 1024 - 1);
          const chunk = await readShowcaseBytes(slot, range.start, end);
          return new Response(new Uint8Array(chunk), {
            status: 206,
            headers: {
              ...base,
              "content-range": `bytes ${range.start}-${range.start + chunk.byteLength - 1}/${meta.size}`,
              "content-length": String(chunk.byteLength),
            },
          });
        }
        const all = await readShowcaseBytes(slot, 0, meta.size - 1);
        return new Response(new Uint8Array(all), {
          status: 200,
          headers: { ...base, "content-length": String(all.byteLength) },
        });
      },
    },
  },
});
