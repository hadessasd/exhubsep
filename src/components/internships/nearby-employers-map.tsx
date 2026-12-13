import { useState } from "react";
import { Building2, ExternalLink, MapPin } from "lucide-react";
import type { HostPlacementMatch } from "@/lib/data/internship-matcher";
import { cn, formatUsd } from "@/lib/utils";

/**
 * Bulletproof mobile + desktop map using native embedded Google Maps (default)
 * with a 1-click OpenStreetMap pin-embed alternative.
 * Zero external JS scripts or CSS CDN race conditions — renders reliably on iOS Safari,
 * Android Chrome, and every desktop browser.
 */
export function NearbyEmployersMap({
  centerLat,
  centerLng,
  locationLabel,
  matches,
  selectedId,
  loading,
}: {
  centerLat: number;
  centerLng: number;
  locationLabel: string;
  matches: HostPlacementMatch[];
  selectedId: string | null;
  onSelect?: (id: string) => void;
  loading?: boolean;
}) {
  const [focusTarget, setFocusTarget] = useState<"company" | "area">("company");
  const [mapEngine, setMapEngine] = useState<"google" | "osm">("google");

  const selectedMatch =
    matches.find((m) => m.id === selectedId) || matches[0] || null;

  const activeLat =
    focusTarget === "company" && selectedMatch ? selectedMatch.lat : centerLat;
  const activeLng =
    focusTarget === "company" && selectedMatch ? selectedMatch.lng : centerLng;

  const googleQuery =
    focusTarget === "company" && selectedMatch
      ? `${selectedMatch.company}, ${selectedMatch.hubCity}`
      : locationLabel;

  const googleEmbedSrc = `https://maps.google.com/maps?q=${encodeURIComponent(
    googleQuery,
  )}&ll=${activeLat.toFixed(5)},${activeLng.toFixed(5)}&z=13&t=m&hl=en&output=embed`;

  const delta = 0.045;
  const osmBbox = [
    (activeLng - delta).toFixed(5),
    (activeLat - delta * 0.7).toFixed(5),
    (activeLng + delta).toFixed(5),
    (activeLat + delta * 0.7).toFixed(5),
  ].join(",");
  const osmEmbedSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
    osmBbox,
  )}&layer=mapnik&marker=${activeLat.toFixed(5)},${activeLng.toFixed(5)}`;

  const externalMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    googleQuery,
  )}`;

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Mobile + Desktop Responsive Map Toolbar */}
      <div className="flex flex-col gap-2.5 border-b border-slate-200 bg-surface px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white">
            {focusTarget === "company" && selectedMatch ? (
              <Building2 className="h-3.5 w-3.5" />
            ) : (
              <MapPin className="h-3.5 w-3.5" />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-fg">
              {focusTarget === "company" && selectedMatch
                ? selectedMatch.company
                : locationLabel}
            </p>
            <p className="truncate text-[11px] text-fg-muted">
              {focusTarget === "company" && selectedMatch
                ? `${selectedMatch.hubCity} · ${selectedMatch.distanceValue} ${selectedMatch.distanceUnit} from your area`
                : `Your Area · ${centerLat.toFixed(3)}, ${centerLng.toFixed(3)}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Toggle between Selected Company Pin & User Area Pin */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setFocusTarget("company")}
              className={cn(
                "rounded-md px-2.5 py-1 transition",
                focusTarget === "company"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              Employer
            </button>
            <button
              type="button"
              onClick={() => setFocusTarget("area")}
              className={cn(
                "rounded-md px-2.5 py-1 transition",
                focusTarget === "area"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              My ZIP / Area
            </button>
          </div>

          {/* Toggle between Google Maps & OpenStreetMap */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setMapEngine("google")}
              className={cn(
                "rounded-md px-2 py-1 transition",
                mapEngine === "google"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              Google
            </button>
            <button
              type="button"
              onClick={() => setMapEngine("osm")}
              className={cn(
                "rounded-md px-2 py-1 transition",
                mapEngine === "osm"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              OSM
            </button>
          </div>

          <a
            href={externalMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-slate-400 hover:text-slate-950"
          >
            Open
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Explicit-Height Native Map Iframe — 100% Mobile & Desktop Compatible */}
      <div className="relative block h-[290px] w-full bg-slate-100 sm:h-[360px]">
        <iframe
          key={`${mapEngine}-${focusTarget}-${activeLat.toFixed(4)}-${activeLng.toFixed(4)}`}
          title={`Map of ${googleQuery}`}
          src={mapEngine === "google" ? googleEmbedSrc : osmEmbedSrc}
          className="block h-full w-full border-0"
          loading="eager"
          allowFullScreen
          referrerPolicy="no-referrer-when-downgrade"
        />

        {loading ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/65 backdrop-blur-[1px]">
            <span className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-800 shadow-sm">
              Updating nearby offices…
            </span>
          </div>
        ) : null}
      </div>

      {/* Clean Footer Strip Below Map (Never Covers Map Controls on Mobile!) */}
      {selectedMatch ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:px-4">
          <div className="min-w-0">
            <span className="font-bold text-slate-900">
              Selected: {selectedMatch.company}
            </span>
            <span className="text-slate-600">
              {" "}
              · {selectedMatch.distanceValue} {selectedMatch.distanceUnit} away
            </span>
          </div>
          <span className="shrink-0 font-semibold text-emerald-700">
            ${selectedMatch.hourlyUsd.toFixed(2)}/hr ·{" "}
            {formatUsd(selectedMatch.fourWeekTotalUsd)} / 4 wks
          </span>
        </div>
      ) : null}
    </div>
  );
}
