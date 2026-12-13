import { useEffect, useMemo, useState } from "react";
import { Crosshair, ExternalLink, MapPin, Minus, Plus } from "lucide-react";
import type { HostPlacementMatch } from "@/lib/data/internship-matcher";
import { cn, formatUsd } from "@/lib/utils";

const TILE_SIZE = 256;
const SUBDOMAINS = ["a", "b", "c", "d"] as const;

function latLngToWorldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

/** Auto-compute ideal zoom (10..14) so user center + all matched nearby pins sit accurately inside the frame. */
function computeBestZoom(
  centerLat: number,
  centerLng: number,
  matches: HostPlacementMatch[],
): number {
  if (!matches.length) return 12;
  let maxDLat = 0.015;
  let maxDLng = 0.015;
  for (const m of matches) {
    maxDLat = Math.max(maxDLat, Math.abs(m.lat - centerLat));
    maxDLng = Math.max(maxDLng, Math.abs(m.lng - centerLng));
  }
  const span = Math.max(maxDLat * 1.4, maxDLng);
  if (span < 0.025) return 14;
  if (span < 0.055) return 13;
  if (span < 0.12) return 12;
  if (span < 0.25) return 11;
  return 10;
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
  const autoZoom = useMemo(
    () => computeBestZoom(centerLat, centerLng, matches),
    [centerLat, centerLng, matches],
  );
  const [zoom, setZoom] = useState<number>(autoZoom);
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number }>({
    lat: centerLat,
    lng: centerLng,
  });

  useEffect(() => {
    setZoom(autoZoom);
    setFocusCoords({ lat: centerLat, lng: centerLng });
  }, [autoZoom, centerLat, centerLng]);

  const viewW = 860;
  const viewH = 420;

  const centerWorld = useMemo(
    () => latLngToWorldPx(focusCoords.lat, focusCoords.lng, zoom),
    [focusCoords.lat, focusCoords.lng, zoom],
  );

  // CartoDB Voyager @2x HD Retina vector-style raster tiles (razor-sharp streets & crisp labels)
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
        const sub = SUBDOMAINS[Math.abs(tx + ty) % SUBDOMAINS.length];
        const left = (centerTileX + dx) * TILE_SIZE - centerWorld.x + viewW / 2;
        const top = ty * TILE_SIZE - centerWorld.y + viewH / 2;
        list.push({
          key: `${zoom}-${tx}-${ty}-${dx}`,
          url: `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${tx}/${ty}@2x.png`,
          left,
          top,
        });
      }
    }
    return list;
  }, [centerWorld, zoom]);

  const selectedMatch =
    matches.find((m) => m.id === selectedId) || matches[0] || null;

  const userPinPt = useMemo(() => {
    const pt = latLngToWorldPx(centerLat, centerLng, zoom);
    return {
      x: pt.x - centerWorld.x + viewW / 2,
      y: pt.y - centerWorld.y + viewH / 2,
    };
  }, [centerLat, centerLng, zoom, centerWorld]);

  const googleMapsUrl = selectedMatch
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${selectedMatch.company} ${selectedMatch.hubCity}`,
      )}`
    : `https://www.google.com/maps/@${centerLat},${centerLng},${zoom}z`;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-xs">
      {/* Crisp Executive Map Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-surface px-4 py-2.5 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white">
            <MapPin className="h-3 w-3" />
          </span>
          <span className="truncate font-semibold text-fg">{locationLabel}</span>
          <span className="hidden font-mono text-[11px] text-muted sm:inline">
            {centerLat.toFixed(4)}, {centerLng.toFixed(4)}
          </span>
        </div>
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-slate-700 hover:text-slate-950 hover:underline"
        >
          Open in Google Maps
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {/* Sharp @2x HD Interactive Map Viewport */}
      <div className="relative h-72 w-full overflow-hidden bg-[#f2efe9] select-none sm:h-[360px]">
        <div
          className="absolute left-1/2 top-1/2"
          style={{
            width: viewW,
            height: viewH,
            marginLeft: -viewW / 2,
            marginTop: -viewH / 2,
          }}
        >
          {/* 2x Retina HD Map Tiles (Crisp streets, zero blur) */}
          <div className="pointer-events-none absolute inset-0">
            {tiles.map((t) => (
              <img
                key={t.key}
                src={t.url}
                alt=""
                width={TILE_SIZE}
                height={TILE_SIZE}
                draggable={false}
                className="absolute max-w-none"
                style={{
                  left: t.left,
                  top: t.top,
                  width: TILE_SIZE,
                  height: TILE_SIZE,
                }}
              />
            ))}
          </div>

          {/* Exact User ZIP / Area Marker Pin */}
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
            style={{ left: userPinPt.x, top: userPinPt.y }}
          >
            <span className="absolute -inset-4 rounded-full bg-blue-600/15 ring-1 ring-blue-600/30" />
            <span className="relative flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-blue-600 shadow-md" />
            <span className="absolute left-1/2 top-5 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900/90 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
              Your Area
            </span>
          </div>

          {/* Accurate Real Employer Markers */}
          {matches.map((m, idx) => {
            const pt = latLngToWorldPx(m.lat, m.lng, zoom);
            const px = pt.x - centerWorld.x + viewW / 2;
            const py = pt.y - centerWorld.y + viewH / 2;
            const inFrame =
              px >= 18 && px <= viewW - 18 && py >= 18 && py <= viewH - 18;
            if (!inFrame) return null;
            const active = selectedMatch?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                title={`${m.company} · ${m.distanceValue} ${m.distanceUnit} away`}
                onClick={() => {
                  onSelect(m.id);
                  setFocusCoords({ lat: m.lat, lng: m.lng });
                }}
                style={{ left: px, top: py }}
                className={cn(
                  "absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold shadow-md transition-all duration-200",
                  active
                    ? "z-30 scale-105 border-white bg-slate-950 text-white ring-2 ring-slate-900/25"
                    : "border-slate-300 bg-white/95 text-slate-900 hover:border-slate-900 hover:bg-white",
                )}
              >
                <span
                  className={cn(
                    "flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold",
                    active ? "bg-white text-slate-950" : "bg-slate-900 text-white",
                  )}
                >
                  {idx + 1}
                </span>
                <span className="hidden max-w-[125px] truncate sm:inline">
                  {m.company}
                </span>
              </button>
            );
          })}
        </div>

        {/* Loading Overlay */}
        {loading ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
            <span className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-800 shadow-sm">
              Scanning verified nearby offices…
            </span>
          </div>
        ) : null}

        {/* Crisp Zoom + Re-center Controls */}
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
          <button
            type="button"
            aria-label="Re-center on your area"
            onClick={() => {
              setFocusCoords({ lat: centerLat, lng: centerLng });
              setZoom(autoZoom);
            }}
            className="flex h-8 w-8 items-center justify-center border-t border-slate-200 text-slate-700 hover:bg-slate-100"
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Selected Employer Detail Card */}
        {selectedMatch ? (
          <div className="absolute bottom-3 left-3 z-30 max-w-[82%] rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-xs">
            <div className="flex items-center gap-2">
              <p className="truncate font-bold text-slate-950">
                {selectedMatch.company}
              </p>
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                {selectedMatch.distanceValue} {selectedMatch.distanceUnit}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-600">
              {selectedMatch.hubCity} · ${selectedMatch.hourlyUsd.toFixed(2)}/hr ({formatUsd(selectedMatch.fourWeekTotalUsd)} / 4 wks)
            </p>
          </div>
        ) : null}

        <div className="absolute bottom-1 right-2 z-20 rounded bg-white/85 px-1.5 py-0.5 text-[9px] text-slate-500">
          © OpenStreetMap · © CARTO
        </div>
      </div>
    </div>
  );
}
