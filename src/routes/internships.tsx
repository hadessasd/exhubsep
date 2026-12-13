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
  DollarSign,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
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
  findClosestInternshipHosts,
  lookupPostalLocation,
  type ResolvedPostalLocation,
  type SupportedCountryId,
} from "@/lib/data/internship-matcher";
import { cn, formatUsd } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { toast } from "sonner";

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
          "Premium guaranteed paid internships starting at $57/hr (4–8 weeks) across the US, Canada, Australia, and UK. Live ZIP employer search, Resume Enhancer + certifications, and live order tracking.",
      },
    ],
  }),
});

const WIZARD_STEPS = [
  { num: 1, label: "Location & Field" },
  { num: 2, label: "Nearby Companies" },
  { num: 3, label: "Upgrades & Resume" },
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
  const [selectedHostId, setSelectedHostId] = useState<string>("");
  // Pre-highlight none or let user pick cleanly (Resume Enhancer sits at #1 Recommended!)
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>(["resume"]);

  useEffect(() => {
    if (!country.regions.includes(region)) {
      setRegion(country.regions[0] || "");
    }
    setResolvedLoc(null);
  }, [country, region]);

  // Live postal / ZIP lookup as customer enters their postal code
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
    }, 360);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [countryId, postalCode, country.regions, region]);

  const matches = useMemo(
    () =>
      findClosestInternshipHosts({
        countryId,
        region,
        postalCode,
        fieldId,
        resolvedLocation: resolvedLoc,
      }),
    [countryId, region, postalCode, fieldId, resolvedLoc],
  );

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
        ? `Target Employer: ${activeHost.company} (${activeHost.hubCity}, ~${activeHost.distanceValue} ${activeHost.distanceUnit}) · Est. $${activeHost.hourlyUsd.toFixed(2)}/hr ($${activeHost.fourWeekTotalUsd.toLocaleString()}/4 wks @ 8h/day)`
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

  async function handleStep1Next() {
    if (!postalCode.trim()) {
      toast.error(`Enter your ${country.postalLabel} so we can search companies near you`);
      return;
    }
    if (!resolvedLoc && !searchingLoc) {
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
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Short, Crisp Product Overview */}
        <div className="mb-6 rounded-3xl border border-border bg-gradient-to-br from-primary-soft/60 via-surface to-surface p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">Premium Placement Service</Badge>
            <Badge variant="outline">Starting at $57/hr · 4–8 Weeks</Badge>
            <Badge variant="outline">Base {formatUsd(INTERNSHIP_FLAT_USD)}</Badge>
          </div>
          <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            ExamHub.shop Guaranteed Paid Internships
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">
            We elevate your resume with verified certifications, connect you
            directly with our hiring-manager network across the US, Canada,
            Australia &amp; UK, and place you in guaranteed 4–8 week roles
            starting at <strong>$57/hr</strong> (<strong>$9,120–$18,240+</strong>{" "}
            at 8 hrs/day) — complete with live order tracking.
          </p>
        </div>

        {/* Clean Step-by-Step Progress Bar */}
        <div className="mb-6 rounded-2xl border border-border bg-surface p-4 shadow-xs">
          <div className="mb-2.5 flex items-center justify-between text-xs font-bold">
            <span className="text-primary">
              Step {step} of 4 · {WIZARD_STEPS[step - 1]!.label}
            </span>
            <span className="text-fg-muted">{progressPct}% complete</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-bg-soft">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-primary transition-all duration-500"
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
                      ? "bg-primary-soft text-primary ring-1 ring-primary/30"
                      : done
                        ? "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        : "text-muted opacity-65",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                      done
                        ? "bg-emerald-600 text-white"
                        : current
                          ? "bg-primary text-primary-fg"
                          : "bg-border text-fg-muted",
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

        {/* STEP 1: Country, State, Live ZIP Search & Work Type */}
        {step === 1 ? (
          <Card className="comic-panel bg-surface">
            <CardContent className="space-y-6 p-5 sm:p-7">
              <div>
                <h2 className="flex items-center gap-2 font-display text-xl font-bold text-fg">
                  <MapPin className="h-5 w-5 text-primary" />
                  Where are you located?
                </h2>
                <p className="mt-1 text-xs text-fg-muted sm:text-sm">
                  Select your country and postal code — we perform a live search
                  to find the closest top-paying employers near you.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {SUPPORTED_INTERNSHIP_COUNTRIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCountryId(c.id)}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs font-bold transition sm:text-sm",
                      countryId === c.id
                        ? "border-primary bg-primary text-primary-fg shadow-sm"
                        : "border-border bg-bg-soft/50 text-fg hover:border-primary/50",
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
                    onChange={(e) => setRegion(e.target.value)}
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
                  <Label className="text-xs font-semibold">
                    {country.postalLabel} *
                  </Label>
                  <div className="relative">
                    <Input
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder={country.postalPlaceholder}
                      className="h-11 rounded-xl pr-9"
                    />
                    {searchingLoc ? (
                      <Loader2 className="absolute right-3 top-3 h-4 w-4 animate-spin text-primary" />
                    ) : resolvedLoc?.liveVerified ? (
                      <CheckCircle2 className="absolute right-3 top-3 h-4 w-4 text-emerald-600" />
                    ) : null}
                  </div>
                  {resolvedLoc?.liveVerified ? (
                    <p className="text-xs font-semibold text-emerald-700">
                      Live location found: {resolvedLoc.city}, {resolvedLoc.state}
                    </p>
                  ) : (
                    <p className="text-[11px] text-muted">
                      Used to calculate live distance to nearby offices &amp; local pay bands.
                    </p>
                  )}
                </div>
              </div>

              <div className="border-t border-border pt-5">
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-fg">
                  <Briefcase className="h-5 w-5 text-primary" />
                  Select your desired work type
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
                            ? "border-primary bg-primary-soft text-primary ring-1 ring-primary/30"
                            : "border-border bg-bg-soft/40 text-fg hover:border-primary/40",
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
                  className="w-full sm:w-auto"
                  onClick={() => void handleStep1Next()}
                >
                  <Search className="h-4 w-4" />
                  Search Nearby Companies &amp; Continue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* STEP 2: Live Nearby Companies + 4–8 Week Pay Calculator */}
        {step === 2 ? (
          <Card className="comic-panel bg-surface">
            <CardContent className="space-y-5 p-5 sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Live Search Results ·{" "}
                    {resolvedLoc?.liveVerified
                      ? `${resolvedLoc.city}, ${resolvedLoc.state}`
                      : `${region} (${postalCode.trim()})`}
                  </span>
                  <h2 className="mt-2 font-display text-xl font-bold text-fg">
                    Closest Top Employers for {activeField.label}
                  </h2>
                  <p className="mt-0.5 text-xs text-fg-muted sm:text-sm">
                    Select your preferred #1 target employer. Pay estimates assume
                    8 hours/day (5 days/week).
                  </p>
                </div>
              </div>

              {/* Crisp Earnings Summary Strip */}
              {activeHost ? (
                <div className="rounded-2xl bg-slate-950 p-4 text-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-emerald-400">
                      <TrendingUp className="h-4 w-4" />
                      Estimated Earnings · {activeHost.company}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px]">
                      <Clock className="h-3 w-3" />8 hrs/day · 40 hrs/week
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2.5 text-center sm:text-left">
                    <div className="rounded-xl bg-white/10 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-300">
                        Hourly Rate
                      </p>
                      <p className="mt-0.5 font-display text-lg font-bold sm:text-xl">
                        ${activeHost.hourlyUsd.toFixed(2)}/hr
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-500/20 p-3 ring-1 ring-emerald-400/40">
                      <p className="text-[10px] uppercase tracking-wider text-emerald-200">
                        4 Weeks (160h)
                      </p>
                      <p className="mt-0.5 font-display text-lg font-bold text-emerald-300 sm:text-xl">
                        {formatUsd(activeHost.fourWeekTotalUsd)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/10 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-300">
                        8 Weeks (320h)
                      </p>
                      <p className="mt-0.5 font-display text-lg font-bold sm:text-xl">
                        {formatUsd(activeHost.eightWeekTotalUsd)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Matched Companies List */}
              <div className="space-y-2.5">
                {matches.map((match, idx) => {
                  const picked = activeHost?.id === match.id;
                  return (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() => setSelectedHostId(match.id)}
                      className={cn(
                        "w-full rounded-2xl border p-4 text-left transition",
                        picked
                          ? "border-primary bg-primary-soft/45 ring-1 ring-primary/30"
                          : "border-border bg-bg-soft/35 hover:border-primary/40",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-surface text-xs font-extrabold text-primary shadow-xs">
                              #{idx + 1}
                            </span>
                            <span className="font-display text-base font-bold text-fg">
                              {match.company}
                            </span>
                            <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                              {match.badge}
                            </span>
                            {picked ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                Selected
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs font-medium text-fg">
                            {match.roleTitle} · {match.workMode}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-fg-muted">
                            <span className="inline-flex items-center gap-1">
                              <Building2 className="h-3 w-3" />
                              {match.hubCity}
                            </span>
                            <span>
                              · ~{match.distanceValue} {match.distanceUnit} away
                            </span>
                            <span>· {match.matchScore}% match</span>
                          </p>
                        </div>

                        <div className="shrink-0 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-right">
                          <p className="flex items-center justify-end gap-0.5 font-display text-lg font-extrabold text-emerald-800">
                            <DollarSign className="h-4 w-4" />
                            {match.hourlyUsd.toFixed(2)}
                            <span className="text-xs font-semibold">/hr</span>
                          </p>
                          <p className="text-[11px] font-bold text-emerald-900">
                            {formatUsd(match.fourWeekTotalUsd)} / 4 wks
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <Button type="button" variant="outline" onClick={() => goToStep(1)}>
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button type="button" size="lg" onClick={() => goToStep(3)}>
                  Continue to Upgrades
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* STEP 3: Optional Upgrades (Resume Enhancer #1 Top Recommended!) */}
        {step === 3 ? (
          <Card className="comic-panel bg-surface">
            <CardContent className="space-y-5 p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-xl font-bold text-fg">
                    <Sparkles className="h-5 w-5 text-primary" />
                    Customize Your Placement Package
                  </h2>
                  <p className="mt-0.5 text-xs text-fg-muted sm:text-sm">
                    Base placement is {formatUsd(INTERNSHIP_FLAT_USD)}. Add our
                    top-recommended Resume Enhancer + certifications or speed
                    upgrades below.
                  </p>
                </div>
                <div className="rounded-xl border border-primary/25 bg-primary-soft/50 px-3.5 py-2 text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
                    Live Total
                  </p>
                  <p className="font-display text-xl font-extrabold text-fg">
                    {formatUsd(totalPriceUsd)}
                  </p>
                </div>
              </div>

              {/* #1 Top Featured Recommended Option: Resume Enhancer + Verified Certifications */}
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
                        ? "border-emerald-500 bg-emerald-50/70 shadow-sm"
                        : "border-primary/35 bg-primary-soft/30 hover:border-primary",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                          <Award className="h-5 w-5" />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-base font-bold text-fg">
                              {topAddon.label}
                            </span>
                            <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                              ★ Top Recommended
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-fg-muted sm:text-sm">
                            {topAddon.description}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        <span className="font-display text-base font-extrabold text-emerald-700">
                          +{formatUsd(topAddon.priceUsd)}
                        </span>
                        <span
                          className={cn(
                            "flex h-5 w-5 items-center justify-center rounded-md border",
                            checked
                              ? "border-emerald-600 bg-emerald-600 text-white"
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

              {/* Remaining Upgrades Grid */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {INTERNSHIP_EXTRAS.slice(1).map((extra) => {
                  const checked = selectedAddonIds.includes(extra.id);
                  return (
                    <button
                      key={extra.id}
                      type="button"
                      onClick={() => toggleAddon(extra.id)}
                      className={cn(
                        "flex flex-col justify-between rounded-2xl border p-3.5 text-left transition",
                        checked
                          ? "border-primary bg-primary-soft/45 ring-1 ring-primary/30"
                          : "border-border bg-bg-soft/35 hover:border-primary/40",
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
                                ? "border-primary bg-primary text-primary-fg"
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
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-extrabold text-primary">
                          +{formatUsd(extra.priceUsd)}
                        </span>
                        {extra.badge ? (
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
                            {extra.badge}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Neat Total Pay Breakdown Bar */}
              <div className="rounded-2xl border border-border bg-bg-soft/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="text-fg-muted">
                    Base Placement ({formatUsd(INTERNSHIP_FLAT_USD)}) +{" "}
                    {selectedAddons.length} Add-On
                    {selectedAddons.length === 1 ? "" : "s"} (+
                    {formatUsd(addonsTotalUsd)})
                  </span>
                  <span className="font-display text-xl font-extrabold text-fg">
                    Total: {formatUsd(totalPriceUsd)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <Button type="button" variant="outline" onClick={() => goToStep(2)}>
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button type="button" size="lg" onClick={() => goToStep(4)}>
                  Continue to Sign &amp; Pay ({formatUsd(totalPriceUsd)})
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* STEP 4: Final Review, Digital Signature, ToS & Payment */}
        {step === 4 ? (
          <div className="space-y-5">
            <Card className="comic-panel border-primary/25 bg-surface">
              <CardContent className="space-y-3 p-5 text-xs sm:p-6 sm:text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-lg font-bold text-fg">
                    <ShieldCheck className="h-5 w-5 text-primary" />
                    Order Review
                  </h2>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => goToStep(3)}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Edit Selections
                  </Button>
                </div>

                <div className="grid gap-2 rounded-xl border border-border bg-bg-soft/45 p-3.5 sm:grid-cols-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      Location
                    </p>
                    <p className="font-semibold text-fg">
                      {resolvedLoc?.liveVerified
                        ? `${resolvedLoc.city}, ${resolvedLoc.state} (${resolvedLoc.postalCode})`
                        : `${region} (${postalCode.trim()})`}{" "}
                      · {country.label}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      Target Role &amp; Company
                    </p>
                    <p className="font-semibold text-primary">
                      {activeHost?.company || "Top Local Match"} · {activeField.label}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      Est. Internship Earnings (8h/day)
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
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      Itemized Order Total
                    </p>
                    <p className="font-display text-lg font-extrabold text-fg">
                      {formatUsd(totalPriceUsd)}{" "}
                      <span className="text-xs font-medium text-fg-muted">
                        (Base {formatUsd(INTERNSHIP_FLAT_USD)} +{" "}
                        {formatUsd(addonsTotalUsd)} add-ons)
                      </span>
                    </p>
                  </div>
                </div>

                {selectedAddons.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedAddons.map((a) => (
                      <span
                        key={a.id}
                        className="rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-fg"
                      >
                        + {a.label} ({formatUsd(a.priceUsd)})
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
