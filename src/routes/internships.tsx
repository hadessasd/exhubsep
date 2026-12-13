import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Shell } from "@/components/layout/shell";
import {
  INTERNSHIP_EXTRAS,
  INTERNSHIP_FIELDS,
  INTERNSHIP_FLAT_USD,
  getProductBySlug,
} from "@/lib/data/catalog";
import {
  SUPPORTED_INTERNSHIP_COUNTRIES,
  getImmediateNearbyMatches,
  getLocationCenter,
  lookupPostalLocation,
  searchLiveNearbyEmployers,
  type HostPlacementMatch,
  type ResolvedPostalLocation,
  type SupportedCountryId,
} from "@/lib/data/internship-matcher";
import { NearbyEmployersMap } from "@/components/internships/nearby-employers-map";
import { cn, formatUsd } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckoutForm } from "@/components/checkout/checkout-form";

export const Route = createFileRoute("/internships")({
  component: InternshipsPage,
  head: () => ({
    meta: [
      {
        title: "Guaranteed Paid Internships from $750 | ExamHub.shop",
      },
      {
        name: "description",
        content:
          "Executive guaranteed paid internships starting at $57/hr (4–8 weeks) across the US, Canada, Australia, and UK. Live nearby employer map, complimentary CV & Resume Enhancer, and live order tracking.",
      },
    ],
  }),
});

const WIZARD_STEPS = [
  { num: 1, label: "Location & Field" },
  { num: 2, label: "Nearby Map" },
  { num: 3, label: "CV & Upgrades" },
  { num: 4, label: "Sign & Pay" },
] as const;

function CrispFlagSvg({ code }: { code: SupportedCountryId }) {
  if (code === "us") {
    return (
      <svg viewBox="0 0 28 20" className="h-4 w-6 shrink-0 rounded-[3px] shadow-xs" aria-hidden>
        <rect width="28" height="20" fill="#ffffff" />
        {[0, 2, 4, 6, 8, 10, 12].map((i) => (
          <rect key={i} y={(i * 20) / 13} width="28" height={20 / 13} fill="#b91c1c" />
        ))}
        <rect width="12" height={(7 * 20) / 13} fill="#1e3a8a" />
        {[2.2, 4.6, 7.0, 9.4].map((x) =>
          [2.0, 4.8, 7.6].map((y) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="0.65" fill="#ffffff" />
          )),
        )}
      </svg>
    );
  }
  if (code === "ca") {
    return (
      <svg viewBox="0 0 28 20" className="h-4 w-6 shrink-0 rounded-[3px] shadow-xs" aria-hidden>
        <rect width="28" height="20" fill="#ffffff" />
        <rect width="7" height="20" fill="#dc2626" />
        <rect x="21" width="7" height="20" fill="#dc2626" />
        <path
          d="M14 4 L15.1 7.2 L17.6 6.4 L16.6 9.3 L18.8 10.2 L16.2 12 L16.6 13.5 L14.5 13.1 L14.5 16.2 L13.5 16.2 L13.5 13.1 L11.4 13.5 L11.8 12 L9.2 10.2 L11.4 9.3 L10.4 6.4 L12.9 7.2 Z"
          fill="#dc2626"
        />
      </svg>
    );
  }
  if (code === "uk") {
    return (
      <svg viewBox="0 0 28 20" className="h-4 w-6 shrink-0 rounded-[3px] shadow-xs" aria-hidden>
        <rect width="28" height="20" fill="#1e3a8a" />
        <path d="M0 0 L28 20 M28 0 L0 20" stroke="#ffffff" strokeWidth="3.6" />
        <path d="M0 0 L28 20 M28 0 L0 20" stroke="#dc2626" strokeWidth="1.5" />
        <path d="M14 0 V20 M0 10 H28" stroke="#ffffff" strokeWidth="5.2" />
        <path d="M14 0 V20 M0 10 H28" stroke="#dc2626" strokeWidth="3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 20" className="h-4 w-6 shrink-0 rounded-[3px] shadow-xs" aria-hidden>
      <rect width="28" height="20" fill="#172554" />
      <rect width="13" height="10" fill="#1e3a8a" />
      <path d="M0 0 L13 10 M13 0 L0 10" stroke="#ffffff" strokeWidth="1.8" />
      <path d="M0 0 L13 10 M13 0 L0 10" stroke="#dc2626" strokeWidth="0.7" />
      <path d="M6.5 0 V10 M0 5 H13" stroke="#ffffff" strokeWidth="2.8" />
      <path d="M6.5 0 V10 M0 5 H13" stroke="#dc2626" strokeWidth="1.5" />
      <circle cx="6.5" cy="15" r="1.7" fill="#ffffff" />
      <circle cx="21" cy="4.5" r="1.1" fill="#ffffff" />
      <circle cx="24" cy="9" r="1.0" fill="#ffffff" />
      <circle cx="19" cy="10.5" r="1.0" fill="#ffffff" />
      <circle cx="21.5" cy="15.5" r="1.3" fill="#ffffff" />
    </svg>
  );
}

function InternshipsPage() {
  const { isAdmin } = Route.useRouteContext();
  const product = getProductBySlug("internship")!;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [countryId, setCountryId] = useState<SupportedCountryId>("us");
  const country = useMemo(
    () =>
      SUPPORTED_INTERNSHIP_COUNTRIES.find((c) => c.id === countryId) ||
      SUPPORTED_INTERNSHIP_COUNTRIES[0]!,
    [countryId],
  );
  const [region, setRegion] = useState<string>(country.regions[0] || "California");
  const [postalCode, setPostalCode] = useState<string>("");
  const [fieldId, setFieldId] = useState<string>("software-engineering");
  const [resolvedLoc, setResolvedLoc] = useState<ResolvedPostalLocation | null>(null);
  const [searchingLoc, setSearchingLoc] = useState(false);

  // Instant synchronous matches (zero empty/null flash) + live Photon OSM boost
  const immediateMatches = useMemo(
    () =>
      getImmediateNearbyMatches({
        countryId,
        region,
        fieldId,
        resolvedLocation: resolvedLoc,
      }),
    [countryId, region, fieldId, resolvedLoc],
  );
  const [liveMatches, setLiveMatches] = useState<HostPlacementMatch[] | null>(null);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [selectedHostId, setSelectedHostId] = useState<string>("");

  const matches = liveMatches && liveMatches.length > 0 ? liveMatches : immediateMatches;

  // CV & Resume Enhancer ($0 Free) is auto-selected by default
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>(["resume"]);

  // Reset region & resolved ZIP ONLY when the customer switches country
  useEffect(() => {
    setRegion((prev) =>
      country.regions.includes(prev) ? prev : country.regions[0] || "",
    );
    setResolvedLoc(null);
  }, [country]);

  // Live postal / ZIP lookup popup as the user types (completely optional)
  useEffect(() => {
    const clean = postalCode.trim();
    if (clean.length < 3) {
      setResolvedLoc(null);
      setSearchingLoc(false);
      return;
    }
    let cancelled = false;
    setSearchingLoc(true);
    const timer = window.setTimeout(async () => {
      const found = await lookupPostalLocation(countryId, clean, region);
      if (cancelled) return;
      setSearchingLoc(false);
      if (found) {
        setResolvedLoc(found);
        const matchedRegion = country.regions.find(
          (r) => r.toLowerCase() === found.state.toLowerCase(),
        );
        if (matchedRegion) setRegion(matchedRegion);
      } else {
        setResolvedLoc(null);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [countryId, postalCode, country.regions]);

  const mapCenter = useMemo(
    () => getLocationCenter(countryId, region, resolvedLoc),
    [countryId, region, resolvedLoc],
  );

  // Reset live boost whenever location or field changes so immediateMatches show right away
  useEffect(() => {
    setLiveMatches(null);
  }, [countryId, region, postalCode, fieldId, resolvedLoc]);

  // Fetch live Photon OSM local offices when entering Step 2
  useEffect(() => {
    if (step !== 2) return;
    let cancelled = false;
    setLoadingMatches(true);
    void searchLiveNearbyEmployers({
      countryId,
      region,
      postalCode,
      fieldId,
      resolvedLocation: resolvedLoc,
    })
      .then((list) => {
        if (cancelled) return;
        setLiveMatches(list);
        setSelectedHostId((prev) =>
          list.some((m) => m.id === prev) ? prev : list[0]?.id || "",
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingMatches(false);
      });
    return () => {
      cancelled = true;
    };
  }, [step, countryId, region, postalCode, fieldId, resolvedLoc]);

  const activeHost = useMemo(
    () => matches.find((m) => m.id === selectedHostId) || matches[0] || null,
    [matches, selectedHostId],
  );

  const selectedAddons = useMemo(
    () =>
      INTERNSHIP_EXTRAS.filter((e) => selectedAddonIds.includes(e.id)).map(
        (e) => ({
          id: e.id,
          label: e.label,
          priceUsd: e.priceUsd,
        }),
      ),
    [selectedAddonIds],
  );

  const paidAddonsCount = useMemo(
    () => selectedAddons.filter((a) => a.priceUsd > 0).length,
    [selectedAddons],
  );

  const addonsTotalUsd = useMemo(
    () => selectedAddons.reduce((sum, a) => sum + a.priceUsd, 0),
    [selectedAddons],
  );

  const totalPriceUsd = INTERNSHIP_FLAT_USD + addonsTotalUsd;
  const hasEightWeek = selectedAddonIds.includes("eight-week-extension");
  const activeField =
    INTERNSHIP_FIELDS.find((f) => f.id === fieldId) || INTERNSHIP_FIELDS[0]!;

  const serviceSummary = useMemo(() => {
    const locLabel = resolvedLoc?.liveVerified
      ? `${resolvedLoc.city}, ${resolvedLoc.state} (${resolvedLoc.postalCode}) · ${country.label}`
      : `${region}${postalCode.trim() ? ` (${postalCode.trim()})` : ""} · ${country.label}`;
    return [
      `Location: ${locLabel}`,
      `Work Track: ${activeField.label}`,
      activeHost
        ? `Selected Nearby Company: ${activeHost.company} (${activeHost.hubCity}, ${activeHost.distanceValue} ${activeHost.distanceUnit} away) · Est. $${activeHost.hourlyUsd.toFixed(2)}/hr ($${activeHost.fourWeekTotalUsd.toLocaleString()}/4 wks @ 8h/day)`
        : null,
    ]
      .filter(Boolean)
      .join(" | ");
  }, [resolvedLoc, country.label, region, postalCode, activeField.label, activeHost]);

  useEffect(() => {
    try {
      localStorage.setItem(
        "examhub.last_checkout",
        JSON.stringify({
          productId: "internship",
          name: "Internship placement",
          priceUsd: totalPriceUsd,
          at: Date.now(),
        }),
      );
      document.cookie = `examhub_last_product=internship; path=/; max-age=${30 * 86400}; SameSite=Lax`;
    } catch {
      /* ignore */
    }
  }, [totalPriceUsd]);

  function toggleAddon(id: string) {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleStep1Continue() {
    if (postalCode.trim() && !resolvedLoc && !searchingLoc) {
      setSearchingLoc(true);
      const found = await lookupPostalLocation(countryId, postalCode.trim(), region);
      setSearchingLoc(false);
      if (found) setResolvedLoc(found);
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goToStep(next: 1 | 2 | 3 | 4) {
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const progressPct = step * 25;

  return (
    <Shell isAdmin={isAdmin}>
      <div className="mx-auto w-full max-w-4xl overflow-x-hidden px-3.5 py-6 sm:px-6 sm:py-10">
        {/* Refined Monochrome Executive Header */}
        <div className="mb-6 rounded-2xl border border-border bg-surface p-5 shadow-xs sm:p-7">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-fg-muted">
            <span className="rounded-md bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
              ExamHub.shop
            </span>
            <span>Starting at $57/hr · 4–8 Weeks</span>
            <span>·</span>
            <span>Base {formatUsd(INTERNSHIP_FLAT_USD)} · Free CV Enhancer</span>
          </div>
          <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            Guaranteed Paid Internship Placement
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">
            White-glove internship placement across the US, Canada, Australia,
            and the UK. Includes our complimentary CV &amp; Resume Enhancer with
            certifications, direct hiring-manager introductions, live nearby
            employer mapping, and private milestone tracking.
          </p>
        </div>

        {/* Clean Step-by-Step Progress Bar (Monochrome Executive) */}
        <div className="mb-6 rounded-2xl border border-border bg-surface p-4 shadow-xs">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold">
            <span className="text-fg">
              Step {step} of 4 — {WIZARD_STEPS[step - 1]!.label}
            </span>
            <span className="font-mono text-fg-muted">{progressPct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-slate-900 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {WIZARD_STEPS.map((s) => {
              const done = step > s.num;
              const current = step === s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={s.num > step}
                  onClick={() => {
                    if (s.num <= step) goToStep(s.num as 1 | 2 | 3 | 4);
                  }}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition sm:text-xs",
                    current
                      ? "bg-slate-900 text-white"
                      : done
                        ? "bg-slate-100 text-slate-900 hover:bg-slate-200"
                        : "text-muted opacity-60",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                      done
                        ? "bg-slate-900 text-white"
                        : current
                          ? "bg-white text-slate-900"
                          : "bg-slate-200 text-slate-600",
                    )}
                  >
                    {done ? <Check className="h-2.5 w-2.5" /> : s.num}
                  </span>
                  <span className="hidden truncate sm:inline">{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 1: Country, State, Optional Live ZIP Popup & Work Type */}
        {step === 1 ? (
          <div key="intern-step-1" className="animate-wizard-step">
          <Card className="border-border bg-surface shadow-xs">
            <CardContent className="space-y-6 p-5 sm:p-7">
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-bold text-fg sm:text-xl">
                  <MapPin className="h-5 w-5 text-slate-900" />
                  1. Location &amp; Work Track
                </h2>
                <p className="mt-1 text-xs text-fg-muted sm:text-sm">
                  Choose your country and region. Adding your postal code is
                  optional, but unlocks street-level nearby company mapping.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {SUPPORTED_INTERNSHIP_COUNTRIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCountryId(c.id)}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition sm:text-sm",
                      countryId === c.id
                        ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                        : "border-border bg-surface text-fg hover:border-slate-400",
                    )}
                  >
                    <CrispFlagSvg code={c.id} />
                    <span className="truncate">{c.label}</span>
                  </button>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    {countryId === "ca"
                      ? "Province / Territory"
                      : countryId === "uk"
                        ? "Region"
                        : "State / Territory"}
                  </Label>
                  <select
                    value={region}
                    onChange={(e) => {
                      setRegion(e.target.value);
                      if (!postalCode.trim()) setResolvedLoc(null);
                    }}
                    className="flex h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-fg"
                  >
                    {country.regions.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label className="flex items-center justify-between text-xs font-semibold">
                    <span>{country.postalLabel}</span>
                    <span className="font-normal text-muted">Optional</span>
                  </Label>
                  <div className="relative">
                    <Input
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder={country.postalPlaceholder}
                      className="h-11 rounded-xl pr-9"
                    />
                    {searchingLoc ? (
                      <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-slate-700" />
                    ) : resolvedLoc?.liveVerified ? (
                      <CheckCircle2 className="absolute right-3 top-3 h-4 w-4 text-emerald-700" />
                    ) : null}
                  </div>

                  {/* Live ZIP Confirmation Popup Card */}
                  {resolvedLoc?.liveVerified ? (
                    <div className="mt-2 flex items-start justify-between gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs shadow-xs">
                      <div className="flex items-start gap-2">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-900" />
                        <div>
                          <p className="font-semibold text-slate-900">
                            {resolvedLoc.city}, {resolvedLoc.state} ({resolvedLoc.postalCode})
                          </p>
                          <p className="text-[11px] text-slate-600">
                            Exact area pin ready — nearby employers will appear on the map next.
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        Verified
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="border-t border-border pt-5">
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-fg">
                  <Briefcase className="h-4 w-4 text-slate-900" />
                  Select work field
                </h3>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {INTERNSHIP_FIELDS.map((field) => {
                    const active = field.id === fieldId;
                    return (
                      <button
                        key={field.id}
                        type="button"
                        onClick={() => {
                          setFieldId(field.id);
                          setSelectedHostId("");
                        }}
                        className={cn(
                          "rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition",
                          active
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-border bg-surface text-fg hover:border-slate-400",
                        )}
                      >
                        {field.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end border-t border-border pt-4">
                <Button
                  type="button"
                  size="lg"
                  className="w-full bg-slate-900 text-white hover:bg-slate-800 sm:w-auto"
                  onClick={() => void handleStep1Continue()}
                >
                  <Search className="h-4 w-4" />
                  View Nearby Companies on Map
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
          </div>
        ) : null}

        {/* STEP 2: Interactive Live Map + Literal Nearby Employers + Earnings */}
        {step === 2 ? (
          <div key="intern-step-2" className="animate-wizard-step">
          <Card className="border-border bg-surface shadow-xs">
            <CardContent className="space-y-5 p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                    Live Map &amp; Local Employer Search
                  </p>
                  <h2 className="mt-0.5 font-display text-lg font-bold text-fg sm:text-xl">
                    {activeField.label} Near {mapCenter.label}
                  </h2>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    Click any pin on the map or company card below to select your
                    preferred local placement target.
                  </p>
                </div>
                <span className="rounded-md border border-border bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                  {loadingMatches
                    ? "Searching…"
                    : `${matches.length} nearby places found`}
                </span>
              </div>

              {/* Interactive OpenStreetMap with exact ZIP pin + numbered nearby company pins */}
              <NearbyEmployersMap
                centerLat={mapCenter.lat}
                centerLng={mapCenter.lng}
                locationLabel={mapCenter.label}
                matches={matches}
                selectedId={activeHost?.id || null}
                onSelect={setSelectedHostId}
                loading={loadingMatches}
              />

              {/* Clean Executive Earnings Summary Bar (8 hrs/day) */}
              {activeHost ? (
                <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 text-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200">
                      Estimated Earnings · {activeHost.company}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />8 hrs/day · 5 days/week
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-2.5">
                    <div className="min-w-0 rounded-xl bg-white/5 p-2.5 sm:p-3">
                      <p className="truncate text-[10px] uppercase tracking-wider text-slate-400">
                        Hourly Pay
                      </p>
                      <p className="mt-0.5 whitespace-nowrap font-display text-sm font-bold sm:text-xl">
                        ${activeHost.hourlyUsd.toFixed(2)}/hr
                      </p>
                    </div>
                    <div className="min-w-0 rounded-xl border border-white/15 bg-white/10 p-2.5 sm:p-3">
                      <p className="truncate text-[10px] uppercase tracking-wider text-slate-300">
                        4 Wks (160h)
                      </p>
                      <p className="mt-0.5 whitespace-nowrap font-display text-sm font-bold text-white sm:text-xl">
                        {formatUsd(activeHost.fourWeekTotalUsd)}
                      </p>
                    </div>
                    <div className="min-w-0 rounded-xl bg-white/5 p-2.5 sm:p-3">
                      <p className="truncate text-[10px] uppercase tracking-wider text-slate-400">
                        8 Wks (320h)
                      </p>
                      <p className="mt-0.5 whitespace-nowrap font-display text-sm font-bold sm:text-xl">
                        {formatUsd(activeHost.eightWeekTotalUsd)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Literal Nearby Companies List */}
              <div className="space-y-2">
                {loadingMatches && matches.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 rounded-xl border border-border py-10 text-sm text-fg-muted">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Finding nearby companies in {mapCenter.label}…
                  </div>
                ) : (
                  matches.map((match, idx) => {
                    const picked = activeHost?.id === match.id;
                    return (
                      <button
                        key={match.id}
                        type="button"
                        onClick={() => setSelectedHostId(match.id)}
                        className={cn(
                          "w-full rounded-xl border p-3.5 text-left transition",
                          picked
                            ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900/15"
                            : "border-border bg-surface hover:border-slate-400",
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={cn(
                                  "flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold",
                                  picked
                                    ? "bg-slate-900 text-white"
                                    : "bg-slate-200 text-slate-800",
                                )}
                              >
                                {idx + 1}
                              </span>
                              <span className="font-display text-sm font-bold text-fg sm:text-base">
                                {match.company}
                              </span>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                {match.liveNearby ? "Live Map Match" : match.badge}
                              </span>
                            </div>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-fg-muted">
                              <span className="inline-flex items-center gap-1">
                                <Building2 className="h-3 w-3" />
                                {match.hubCity}
                              </span>
                              <span>
                                · {match.distanceValue} {match.distanceUnit} away
                              </span>
                              <span>· {match.workMode}</span>
                            </p>
                          </div>

                          <div className="shrink-0 text-right">
                            <p className="font-display text-base font-bold text-fg">
                              ${match.hourlyUsd.toFixed(2)}
                              <span className="text-xs font-normal text-fg-muted">/hr</span>
                            </p>
                            <p className="text-[11px] font-semibold text-emerald-700">
                              {formatUsd(match.fourWeekTotalUsd)} / 4 wks
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px] w-full sm:w-auto"
                  onClick={() => goToStep(1)}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button
                  type="button"
                  size="lg"
                  className="min-h-[44px] w-full bg-slate-900 text-white hover:bg-slate-800 sm:w-auto"
                  onClick={() => goToStep(3)}
                >
                  Continue to CV &amp; Upgrades
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
          </div>
        ) : null}

        {/* STEP 3: Free Auto-Selected CV Enhancer ($0) + Optional Paid Upgrades */}
        {step === 3 ? (
          <div key="intern-step-3" className="animate-wizard-step">
          <Card className="border-border bg-surface shadow-xs">
            <CardContent className="space-y-5 p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-fg sm:text-xl">
                    3. Complimentary CV Enhancer &amp; Optional Upgrades
                  </h2>
                  <p className="mt-0.5 text-xs text-fg-muted sm:text-sm">
                    Base placement is {formatUsd(INTERNSHIP_FLAT_USD)}. The CV &amp;
                    Resume Enhancer is included free ($0) and auto-selected for you.
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-slate-50 px-3.5 py-2 text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-fg-muted">
                    Order Total
                  </p>
                  <p className="font-display text-xl font-extrabold text-fg">
                    {formatUsd(totalPriceUsd)}
                  </p>
                </div>
              </div>

              {/* #1 Top Slot: FREE ($0) Auto-Selected CV & Resume Enhancer */}
              {(() => {
                const topAddon = INTERNSHIP_EXTRAS[0]!;
                const checked = selectedAddonIds.includes(topAddon.id);
                return (
                  <button
                    type="button"
                    onClick={() => toggleAddon(topAddon.id)}
                    className={cn(
                      "w-full rounded-2xl border-2 p-4 text-left transition",
                      checked
                        ? "border-slate-900 bg-slate-50"
                        : "border-border bg-surface hover:border-slate-400",
                    )}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                          <Award className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-bold text-fg sm:text-base">
                              {topAddon.label}
                            </span>
                            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                              Included Free · $0
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-fg-muted sm:text-sm">
                            {topAddon.description}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 pt-2.5 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                        <span className="font-display text-sm font-bold text-emerald-700">
                          $0 Free
                        </span>
                        <span
                          className={cn(
                            "flex h-5 w-5 items-center justify-center rounded-md border",
                            checked
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-border bg-surface",
                          )}
                        >
                          {checked ? <Check className="h-3.5 w-3.5" /> : null}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })()}

              {/* Clean 2-Column Paid Upgrades Grid */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {INTERNSHIP_EXTRAS.slice(1).map((extra) => {
                  const checked = selectedAddonIds.includes(extra.id);
                  return (
                    <button
                      key={extra.id}
                      type="button"
                      onClick={() => toggleAddon(extra.id)}
                      className={cn(
                        "flex flex-col justify-between rounded-xl border p-3.5 text-left transition",
                        checked
                          ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900/15"
                          : "border-border bg-surface hover:border-slate-400",
                      )}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-bold text-fg">
                            {extra.label}
                          </span>
                          <span
                            className={cn(
                              "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                              checked
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-border bg-surface",
                            )}
                          >
                            {checked ? <Check className="h-3.5 w-3.5" /> : null}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-fg-muted">
                          {extra.description}
                        </p>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-fg">
                          +{formatUsd(extra.priceUsd)}
                        </span>
                        {extra.badge ? (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {extra.badge}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Clean Live Total Bar */}
              <div className="rounded-xl border border-border bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="text-fg-muted">
                    Base ({formatUsd(INTERNSHIP_FLAT_USD)}) + CV Enhancer ($0)
                    {paidAddonsCount > 0
                      ? ` + ${paidAddonsCount} paid upgrade${paidAddonsCount === 1 ? "" : "s"} (+${formatUsd(addonsTotalUsd)})`
                      : ""}
                  </span>
                  <span className="font-display text-xl font-extrabold text-fg">
                    Total: {formatUsd(totalPriceUsd)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px] w-full sm:w-auto"
                  onClick={() => goToStep(2)}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button
                  type="button"
                  size="lg"
                  className="min-h-[44px] w-full bg-slate-900 text-white hover:bg-slate-800 sm:w-auto"
                  onClick={() => goToStep(4)}
                >
                  Continue to Sign &amp; Pay ({formatUsd(totalPriceUsd)})
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
          </div>
        ) : null}

        {/* STEP 4: Final Summary, ROI % Comparison, Digital Signature, Hidden-Until-Clicked ToS & Payment */}
        {step === 4 ? (
          <div key="intern-step-4" className="animate-wizard-step space-y-5">
            {(() => {
              const estHourly = activeHost ? activeHost.hourlyUsd : 57.0;
              const estEarnings = activeHost
                ? hasEightWeek
                  ? activeHost.eightWeekTotalUsd
                  : activeHost.fourWeekTotalUsd
                : hasEightWeek
                  ? 18240
                  : 9120;
              const estNetProfit = Math.max(0, estEarnings - totalPriceUsd);
              const roiPct = Math.round(((estEarnings - totalPriceUsd) / Math.max(1, totalPriceUsd)) * 100);
              const dailyPay = estHourly * 8;
              const paybackDays = Math.max(1, Number((totalPriceUsd / Math.max(1, dailyPay)).toFixed(1)));
              const est8WkEarnings = activeHost ? activeHost.eightWeekTotalUsd : 18240;
              const roi8WkPct = Math.round(((est8WkEarnings - totalPriceUsd) / Math.max(1, totalPriceUsd)) * 100);

              return (
                <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5 text-white shadow-sm sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                        Return on Investment Analysis ({hasEightWeek ? "8 Weeks · 320 hrs" : "4 Weeks · 160 hrs"} @ 8 hrs/day)
                      </p>
                      <h2 className="mt-1 font-display text-lg font-bold text-white sm:text-xl">
                        You Pay {formatUsd(totalPriceUsd)} → Est. Earnings {formatUsd(estEarnings)}
                      </h2>
                    </div>
                    <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-display text-base font-extrabold text-emerald-300">
                      +{roiPct.toLocaleString()}% Est. ROI
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-xl bg-white/5 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">
                        You Pay Today
                      </p>
                      <p className="mt-0.5 font-display text-lg font-bold text-white">
                        {formatUsd(totalPriceUsd)}
                      </p>
                      <p className="text-[11px] text-slate-400">One-time fee</p>
                    </div>
                    <div className="rounded-xl bg-white/5 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">
                        Est. Gross Pay
                      </p>
                      <p className="mt-0.5 font-display text-lg font-bold text-white">
                        {formatUsd(estEarnings)}
                      </p>
                      <p className="text-[11px] text-slate-400">${estHourly.toFixed(2)}/hr × 8h/d</p>
                    </div>
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-emerald-200">
                        Est. Net Gain
                      </p>
                      <p className="mt-0.5 font-display text-lg font-bold text-emerald-300">
                        +{formatUsd(estNetProfit)}
                      </p>
                      <p className="text-[11px] text-emerald-200/80">After placement fee</p>
                    </div>
                    <div className="rounded-xl bg-white/5 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">
                        Payback Time
                      </p>
                      <p className="mt-0.5 font-display text-lg font-bold text-white">
                        ~{paybackDays} days
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {hasEightWeek ? "Full 8-week return" : `8 wks: +${roi8WkPct.toLocaleString()}% ROI`}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}
            <Card className="border-border bg-surface shadow-xs">
              <CardContent className="space-y-3 p-5 text-xs sm:p-6 sm:text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-lg font-bold text-fg">
                    <ShieldCheck className="h-5 w-5 text-slate-900" />
                    Order Summary
                  </h2>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => goToStep(3)}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Edit Options
                  </Button>
                </div>

                <div className="grid gap-3 rounded-xl border border-border bg-slate-50 p-4 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Location
                    </p>
                    <p className="font-semibold text-fg">
                      {mapCenter.label} · {country.label}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Selected Nearby Employer
                    </p>
                    <p className="font-semibold text-fg">
                      {activeHost
                        ? `${activeHost.company} (${activeHost.distanceValue} ${activeHost.distanceUnit})`
                        : activeField.label}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Est. Earnings (8 hrs/day)
                    </p>
                    <p className="font-semibold text-emerald-700">
                      ${activeHost ? activeHost.hourlyUsd.toFixed(2) : "57.00"}/hr ·{" "}
                      {activeHost
                        ? formatUsd(
                            hasEightWeek
                              ? activeHost.eightWeekTotalUsd
                              : activeHost.fourWeekTotalUsd,
                          )
                        : "$9,120+"}{" "}
                      ({hasEightWeek ? "8 wks" : "4 wks"})
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Total Due
                    </p>
                    <p className="font-display text-lg font-extrabold text-fg">
                      {formatUsd(totalPriceUsd)}{" "}
                      <span className="text-xs font-normal text-fg-muted">
                        (Base {formatUsd(INTERNSHIP_FLAT_USD)} +{" "}
                        {formatUsd(addonsTotalUsd)} upgrades)
                      </span>
                    </p>
                  </div>
                </div>

                {selectedAddons.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedAddons.map((a) => (
                      <span
                        key={a.id}
                        className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-fg"
                      >
                        {a.label} ({a.priceUsd === 0 ? "Free · $0" : `+${formatUsd(a.priceUsd)}`})
                      </span>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <CheckoutForm
              product={product}
              totalPriceUsd={totalPriceUsd}
              selectedAddons={selectedAddons}
              serviceSummary={serviceSummary}
            />
          </div>
        ) : null}
      </div>
    </Shell>
  );
}
