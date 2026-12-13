import { useEffect, useRef, useState } from "react";
import { Crosshair, ExternalLink, Map as MapIcon, MapPin } from "lucide-react";
import type { HostPlacementMatch } from "@/lib/data/internship-matcher";
import { cn, formatUsd } from "@/lib/utils";

/* Minimal typed surface for dynamically loaded Leaflet 1.9.4 */
interface LeafletMap {
  setView: (coords: [number, number], zoom: number, opts?: Record<string, unknown>) => void;
  flyTo: (coords: [number, number], zoom: number, opts?: Record<string, unknown>) => void;
  fitBounds: (bounds: [[number, number], [number, number]], opts?: Record<string, unknown>) => void;
  invalidateSize: () => void;
  remove: () => void;
}
interface LeafletLayerGroup {
  addTo: (map: LeafletMap) => LeafletLayerGroup;
  clearLayers: () => void;
}
interface LeafletMarker {
  addTo: (group: LeafletLayerGroup) => LeafletMarker;
  bindPopup: (html: string, opts?: Record<string, unknown>) => LeafletMarker;
  openPopup: () => LeafletMarker;
  on: (event: string, fn: () => void) => LeafletMarker;
}
interface LeafletStatic {
  map: (el: HTMLElement, opts: Record<string, unknown>) => LeafletMap;
  tileLayer: (url: string, opts: Record<string, unknown>) => {
    addTo: (map: LeafletMap) => unknown;
    on: (ev: string, fn: () => void) => unknown;
  };
  layerGroup: () => LeafletLayerGroup;
  divIcon: (opts: Record<string, unknown>) => unknown;
  marker: (coords: [number, number], opts?: Record<string, unknown>) => LeafletMarker;
}

declare global {
  interface Window {
    L?: LeafletStatic;
  }
}

let leafletPromise: Promise<LeafletStatic | null> | null = null;

function loadLeaflet(): Promise<LeafletStatic | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;

  leafletPromise = new Promise((resolve) => {
    const cssId = "examhub-leaflet-css";
    if (!document.getElementById(cssId)) {
      const link = document.createElement("link");
      link.id = cssId;
      link.rel = "stylesheet";
      link.href = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    const tryScript = (src: string, fallbackSrc?: string) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve(window.L || null);
      s.onerror = () => {
        if (fallbackSrc) {
          tryScript(fallbackSrc);
        } else {
          leafletPromise = null;
          resolve(null);
        }
      };
      document.head.appendChild(s);
    };

    tryScript(
      "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js",
      "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
    );
  });

  return leafletPromise;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LeafletLayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, LeafletMarker>>(new Map());

  const [viewMode, setViewMode] = useState<"interactive" | "google">("interactive");
  const [leafletFailed, setLeafletFailed] = useState(false);
  const [mapReady, setMapReady] = useState(0);

  const selectedMatch =
    matches.find((m) => m.id === selectedId) || matches[0] || null;

  // Mount real interactive Leaflet map with CartoDB Voyager HD (@2x) + Esri fallback
  useEffect(() => {
    if (viewMode !== "interactive") return;
    let cancelled = false;

    void loadLeaflet().then((L) => {
      if (cancelled) return;
      if (!L || !containerRef.current) {
        setLeafletFailed(true);
        return;
      }

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const map = L.map(containerRef.current, {
        center: [centerLat, centerLng],
        zoom: 12,
        zoomControl: true,
        scrollWheelZoom: false,
      });

      const carto = L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
        {
          subdomains: "abcd",
          maxZoom: 19,
          attribution: "&copy; OpenStreetMap &copy; CARTO",
        },
      );
      let switchedToFallback = false;
      carto.on("tileerror", () => {
        if (switchedToFallback) return;
        switchedToFallback = true;
        L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
          { maxZoom: 18, attribution: "&copy; Esri" },
        ).addTo(map);
      });
      carto.addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerRef.current = group;
      setMapReady((n) => n + 1);

      // Ensure crisp sizing after animation completes
      window.setTimeout(() => map.invalidateSize(), 200);
    });

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerRef.current = null;
        markerMapRef.current.clear();
      }
    };
  }, [viewMode]);

  // Render exact user pin + nearby company markers & auto-fit bounds cleanly
  useEffect(() => {
    const L = window.L;
    const map = mapRef.current;
    const group = layerRef.current;
    if (!L || !map || !group || viewMode !== "interactive") return;

    group.clearLayers();
    markerMapRef.current.clear();

    // Blue radar pin for the user's exact ZIP / area
    const userIcon = L.divIcon({
      className: "",
      iconSize: [24, 24],
      iconAnchor: [12, 12],
      html: `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
        <span style="position:absolute;inset:-6px;border-radius:9999px;background:rgba(37,99,235,0.22);border:1px solid rgba(37,99,235,0.45);"></span>
        <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></span>
      </div>`,
    });
    L.marker([centerLat, centerLng], { icon: userIcon })
      .addTo(group)
      .bindPopup(
        `<div style="font-family:system-ui,sans-serif;font-size:12px;"><strong>Your Location</strong><br/>${escapeHtml(locationLabel)}</div>`,
      );

    // Numbered company markers
    const points: Array<[number, number]> = [[centerLat, centerLng]];
    matches.forEach((m, idx) => {
      points.push([m.lat, m.lng]);
      const isActive = selectedMatch?.id === m.id;
      const bg = isActive ? "#0f172a" : "#ffffff";
      const fg = isActive ? "#ffffff" : "#0f172a";
      const border = isActive ? "#ffffff" : "#94a3b8";
      const badgeBg = isActive ? "#ffffff" : "#0f172a";
      const badgeFg = isActive ? "#0f172a" : "#ffffff";

      const icon = L.divIcon({
        className: "",
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:${bg};color:${fg};border:2px solid ${border};box-shadow:0 3px 10px rgba(15,23,42,0.28);font-family:system-ui,sans-serif;font-size:12px;font-weight:800;cursor:pointer;transform:${isActive ? "scale(1.16)" : "scale(1)"};">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:9999px;background:${badgeBg};color:${badgeFg};">${idx + 1}</span>
        </div>`,
      });

      const marker = L.marker([m.lat, m.lng], { icon })
        .addTo(group)
        .bindPopup(
          `<div style="font-family:system-ui,sans-serif;min-width:170px;line-height:1.4;">
            <div style="font-weight:700;font-size:13px;color:#0f172a;">${escapeHtml(m.company)}</div>
            <div style="font-size:11px;color:#475569;margin-top:2px;">${escapeHtml(m.hubCity)}</div>
            <div style="font-size:11px;font-weight:700;color:#047857;margin-top:4px;">$${m.hourlyUsd.toFixed(2)}/hr · ${formatUsd(m.fourWeekTotalUsd)} / 4 wks · ${m.distanceValue} ${m.distanceUnit}</div>
          </div>`,
        );

      marker.on("click", () => onSelect(m.id));
      markerMapRef.current.set(m.id, marker);
    });

    // Fit map cleanly around user pin + nearby matches (capped cleanly if remote hubs are far)
    const nearbyPts = points.filter(
      ([lat, lng]) =>
        Math.abs(lat - centerLat) < 1.5 && Math.abs(lng - centerLng) < 1.5,
    );
    const fitPts = nearbyPts.length >= 2 ? nearbyPts : points;
    if (fitPts.length >= 2) {
      let minLat = fitPts[0]![0],
        maxLat = fitPts[0]![0],
        minLng = fitPts[0]![1],
        maxLng = fitPts[0]![1];
      for (const [lat, lng] of fitPts) {
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
      }
      map.fitBounds(
        [
          [minLat, minLng],
          [maxLat, maxLng],
        ],
        { padding: [46, 46], maxZoom: 14 },
      );
    } else {
      map.setView([centerLat, centerLng], 12);
    }
  }, [centerLat, centerLng, locationLabel, matches, selectedMatch?.id, viewMode, onSelect, mapReady]);

  function focusSelectedPin() {
    const map = mapRef.current;
    if (!map || !selectedMatch) return;
    map.flyTo([selectedMatch.lat, selectedMatch.lng], 13, { duration: 0.65 });
    const marker = markerMapRef.current.get(selectedMatch.id);
    if (marker) marker.openPopup();
  }

  function recenterUserArea() {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo([centerLat, centerLng], 12, { duration: 0.6 });
  }

  const showGoogleEmbed = viewMode === "google" || leafletFailed;
  const googleEmbedQuery = selectedMatch
    ? `${selectedMatch.company} ${selectedMatch.hubCity}`
    : locationLabel;
  const googleEmbedSrc = `https://maps.google.com/maps?q=${encodeURIComponent(googleEmbedQuery)}&t=&z=13&ie=UTF8&iwloc=&output=embed`;
  const googleExternalUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(googleEmbedQuery)}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Crisp Executive Map Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-surface px-4 py-2.5 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white">
            <MapPin className="h-3 w-3" />
          </span>
          <span className="truncate font-semibold text-fg">{locationLabel}</span>
        </div>

        <div className="flex items-center gap-2">
          {!leafletFailed ? (
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setViewMode("interactive")}
                className={cn(
                  "rounded-md px-2 py-1 transition",
                  viewMode === "interactive"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                Interactive Pins
              </button>
              <button
                type="button"
                onClick={() => setViewMode("google")}
                className={cn(
                  "rounded-md px-2 py-1 transition",
                  viewMode === "google"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                Google Maps
              </button>
            </div>
          ) : null}

          <a
            href={googleExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-slate-700 hover:text-slate-950 hover:underline"
          >
            <span className="hidden sm:inline">Open Maps</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Map Viewport */}
      <div className="relative h-72 w-full bg-slate-100 sm:h-[380px]">
        {showGoogleEmbed ? (
          <iframe
            title={`Map of ${googleEmbedQuery}`}
            src={googleEmbedSrc}
            className="h-full w-full border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        ) : (
          <div ref={containerRef} className="z-0 h-full w-full" />
        )}

        {loading ? (
          <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
            <span className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-800 shadow-sm">
              Searching verified offices near {locationLabel}…
            </span>
          </div>
        ) : null}

        {/* Quick Focus Controls on Interactive Mode */}
        {!showGoogleEmbed ? (
          <div className="absolute right-3 top-3 z-[400] flex flex-col gap-1.5">
            <button
              type="button"
              onClick={recenterUserArea}
              title="Center on your location"
              className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white/95 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
            >
              <Crosshair className="h-3.5 w-3.5 text-blue-600" />
              My Area
            </button>
            {selectedMatch ? (
              <button
                type="button"
                onClick={focusSelectedPin}
                title="Fly to selected company"
                className="flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-sm hover:bg-slate-800"
              >
                <MapIcon className="h-3.5 w-3.5" />
                Focus #{matches.findIndex((m) => m.id === selectedMatch.id) + 1}
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Selected Company Floating Summary */}
        {selectedMatch && !showGoogleEmbed ? (
          <div className="pointer-events-none absolute bottom-3 left-3 z-[400] max-w-[82%] rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2 text-xs shadow-md backdrop-blur-xs">
            <p className="truncate font-bold text-slate-950">
              {selectedMatch.company}
            </p>
            <p className="truncate text-[11px] text-slate-600">
              {selectedMatch.hubCity} · {selectedMatch.distanceValue}{" "}
              {selectedMatch.distanceUnit} · ${selectedMatch.hourlyUsd.toFixed(2)}/hr
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
