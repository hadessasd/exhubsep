import { useMemo, useState } from "react";
import { ExternalLink, MapPin, Minus, Plus } from "lucide-react";
import type { HostPlacementMatch } from "@/lib/data/internship-matcher";
import { cn } from "@/lib/utils";

const TILE_SIZE = 256;

function latLngToWorldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function NearbyEmployersMap({
  centerLat,
  centerLng,
  locationLabel,
  matches,
  selectedId,
  onSelect,
  loading,
}: {
  centerLat: number;
  centerLng: number;
  locationLabel: string;
  matches: HostPlacementMatch[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading?: boolean;
}) {
  const [zoom, setZoom] = useState<number>(12);
  const viewW = 768;
  const viewH = 384;

  const centerWorld = useMemo(
    () => latLngToWorldPx(centerLat, centerLng, zoom),
    [centerLat, centerLng, zoom],
  );

  const tiles = useMemo(() => {
    const maxTile = Math.pow(2, zoom);
    const centerTileX = Math.floor(centerWorld.x / TILE_SIZE);
    const centerTileY = Math.floor(centerWorld.y / TILE_SIZE);
    const list: Array<{ key: string; url: string; left: number; top: number }> = [];
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = ((centerTileX + dx) % maxTile + maxTile) % maxTile;
        const ty = centerTileY + dy;
        if (ty < 0 || ty >= maxTile) continue;
        const left = (centerTileX + dx) * TILE_SIZE - centerWorld.x + viewW / 2;
        const top = ty * TILE_SIZE - centerWorld.y + viewH / 2;
        list.push({
          key: `${zoom}-${tx}-${ty}-${dx}`,
          url: `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`,
          left,
          top,
        });
      }
    }
    return list;
  }, [centerWorld, zoom]);

  const selectedMatch =
    matches.find((m) => m.id === selectedId) || matches[0] || null;

  const googleMapsUrl = selectedMatch
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${selectedMatch.company} ${selectedMatch.hubCity}`,
      )}`
    : `https://www.openstreetmap.org/?mlat=${centerLat}&mlon=${centerLng}#map=${zoom}/${centerLat}/${centerLng}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-slate-100 shadow-xs">
      {/* Top Map Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2.5 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-900" />
          <span className="truncate font-semibold text-fg">{locationLabel}</span>
          <span className="hidden font-mono text-[11px] text-muted sm:inline">
            ({centerLat.toFixed(3)}, {centerLng.toFixed(3)})
          </span>
        </div>
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-slate-700 hover:text-slate-950 hover:underline"
        >
          Open in Maps
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {/* Interactive Tile Canvas */}
      <div className="relative h-64 w-full overflow-hidden bg-slate-200 select-none sm:h-80">
        {/* Centered 768x384 viewport anchored to container center */}
        <div
          className="absolute left-1/2 top-1/2"
          style={{
            width: viewW,
            height: viewH,
            marginLeft: -viewW / 2,
            marginTop: -viewH / 2,
          }}
        >
          {/* OpenStreetMap Tiles (subtle executive desaturated tone) */}
          <div className="pointer-events-none absolute inset-0 [filter:grayscale(35%)_contrast(1.03)]">
            {tiles.map((t) => (
              <img
                key={t.key}
                src={t.url}
                alt=""
                width={TILE_SIZE}
                height={TILE_SIZE}
                draggable={false}
                className="absolute max-w-none"
                style={{ left: t.left, top: t.top, width: TILE_SIZE, height: TILE_SIZE }}
              />
            ))}
          </div>

          {/* Center User ZIP / Area Pin */}
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
            style={{ left: viewW / 2, top: viewH / 2 }}
          >
            <span className="absolute -inset-3 rounded-full bg-slate-900/15" />
            <span className="relative flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-slate-900 shadow-md" />
          </div>

          {/* Real Nearby Company Pins */}
          {matches.map((m, idx) => {
            const pt = latLngToWorldPx(m.lat, m.lng, zoom);
            const px = pt.x - centerWorld.x + viewW / 2;
            const py = pt.y - centerWorld.y + viewH / 2;
            // Keep pin cleanly within visible frame edges if zoomed tightly
            const clampedX = Math.max(24, Math.min(viewW - 24, px));
            const clampedY = Math.max(24, Math.min(viewH - 24, py));
            const active = selectedMatch?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                title={`${m.company} (~${m.distanceValue} ${m.distanceUnit})`}
                onClick={() => onSelect(m.id)}
                style={{ left: clampedX, top: clampedY }}
                className={cn(
                  "absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-bold shadow-md transition",
                  active
                    ? "z-30 scale-105 border-white bg-slate-950 text-white ring-2 ring-slate-900/25"
                    : "border-slate-300 bg-white/95 text-slate-900 hover:border-slate-900 hover:bg-white",
                )}
              >
                <span
                  className={cn(
                    "flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-extrabold",
                    active ? "bg-white text-slate-950" : "bg-slate-900 text-white",
                  )}
                >
                  {idx + 1}
                </span>
                <span className="hidden max-w-[110px] truncate sm:inline">
                  {m.company}
                </span>
              </button>
            );
          })}
        </div>

        {/* Loading overlay */}
        {loading ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
            <span className="rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-slate-800 shadow-sm">
              Searching live nearby employers…
            </span>
          </div>
        ) : null}

        {/* Zoom Controls */}
        <div className="absolute right-3 top-3 z-30 flex flex-col overflow-hidden rounded-xl border border-slate-300 bg-white/95 shadow-sm">
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(15, z + 1))}
            className="flex h-8 w-8 items-center justify-center text-slate-700 hover:bg-slate-100"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(9, z - 1))}
            className="flex h-8 w-8 items-center justify-center border-t border-slate-200 text-slate-700 hover:bg-slate-100"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>

        {/* Selected Pin Floating Info Card */}
        {selectedMatch ? (
          <div className="absolute bottom-3 left-3 z-30 max-w-[82%] rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-md backdrop-blur-xs">
            <p className="truncate font-bold text-slate-950">
              {selectedMatch.company}
            </p>
            <p className="truncate text-[11px] text-slate-600">
              {selectedMatch.hubCity} · {selectedMatch.distanceValue}{" "}
              {selectedMatch.distanceUnit} away · ${selectedMatch.hourlyUsd.toFixed(2)}/hr
            </p>
          </div>
        ) : null}

        {/* Minimal OSM Attribution */}
        <div className="absolute bottom-1 right-2 z-20 rounded bg-white/80 px-1.5 py-0.5 text-[9px] text-slate-500">
          © OpenStreetMap
        </div>
      </div>
    </div>
  );
}
