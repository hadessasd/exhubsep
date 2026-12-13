import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  DollarSign,
  Globe2,
  MapPin,
  Search,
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
  type SupportedCountryId,
} from "@/lib/data/internship-matcher";
import { cn, formatUsd } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckoutForm } from "@/components/checkout/checkout-form";

export const Route = createFileRoute("/internships")({
  component: InternshipsPage,
  head: () => ({
    meta: [
      {
        title: "Guaranteed Paid Internships from $750 | US, CA, AU & UK — ExamHub",
      },
      {
        name: "description",
        content:
          "Guaranteed paid internship placement across the US, Canada, Australia, and UK starting at $750. Auto-match closest top employers with $57.60/hr+ pay estimates and live order tracking.",
      },
    ],
  }),
});

function InternshipsPage() {
  const { isAdmin } = Route.useRouteContext();
  const product = getProductBySlug("internship")!;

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
  const [selectedHostId, setSelectedHostId] = useState<string>("");
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);

  useEffect(() => {
    if (!country.regions.includes(region)) {
      setRegion(country.regions[0] || "");
    }
  }, [country, region]);

  const matches = useMemo(
    () =>
      findClosestInternshipHosts({
        countryId,
        region,
        postalCode,
        fieldId,
      }),
    [countryId, region, postalCode, fieldId],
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
    const parts = [
      `Country: ${country.label}`,
      `State/Region: ${region}`,
      postalCode.trim() ? `${country.postalLabel}: ${postalCode.trim()}` : null,
      `Field: ${activeField.label}`,
      activeHost
        ? `Top Matched Host: ${activeHost.company} (${activeHost.hubCity}, ~${activeHost.distanceValue} ${activeHost.distanceUnit}) · Est. $${activeHost.hourlyUsd.toFixed(2)}/hr ($${activeHost.fourWeekTotalUsd.toLocaleString()}/4 wks @ 8h/day)`
        : null,
    ].filter(Boolean);
    return parts.join(" | ");
  }, [country, region, postalCode, activeField, activeHost]);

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

  return (
    <Shell isAdmin={isAdmin}>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero Header */}
        <div className="mb-8 rounded-3xl border border-border bg-gradient-to-br from-primary-soft/60 via-surface to-surface p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">Guaranteed Placement</Badge>
            <Badge variant="outline">US · Canada · Australia · UK</Badge>
            <Badge variant="outline">Base {formatUsd(INTERNSHIP_FLAT_USD)}</Badge>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
            Paid Internship Placement &amp; Host Auto-Matcher
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-fg-muted sm:text-base">
            Enter your country, state/region, and postal code, pick your desired
            work track, and our matcher automatically finds the closest top host
            companies with estimated hourly pay and 4-week total earnings
            (averaging 8 hours/day). Every order includes a private live tracking
            link.
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border/80 bg-surface/90 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Starting Base Fee
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-fg">
                {formatUsd(INTERNSHIP_FLAT_USD)}
              </p>
              <p className="text-xs text-fg-muted">Customize with optional boosters below</p>
            </div>
            <div className="rounded-2xl border border-border/80 bg-surface/90 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Est. Top Match Pay
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700">
                ${activeHost ? activeHost.hourlyUsd.toFixed(2) : "57.60"}
                <span className="text-sm font-semibold text-fg-muted"> / hr</span>
              </p>
              <p className="text-xs text-fg-muted">
                {activeHost
                  ? `${formatUsd(activeHost.fourWeekTotalUsd)} over 4 weeks (8h/day)`
                  : "$9,216+ over 4 weeks (8h/day)"}
              </p>
            </div>
            <div className="rounded-2xl border border-border/80 bg-surface/90 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Live Order Tracking
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-primary">
                Included
              </p>
              <p className="text-xs text-fg-muted">
                Private /progress link + verified paid receipt
              </p>
            </div>
          </div>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Left 7 cols: Interactive Location + Work Type + Auto-Matched Hosts + Priced Add-Ons */}
          <div className="space-y-6 lg:col-span-7">
            {/* Step 1: Location Selector */}
            <Card className="comic-panel bg-surface">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <MapPin className="h-5 w-5 text-primary" />
                  1. Your Location (US, Canada, Australia &amp; UK)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SUPPORTED_INTERNSHIP_COUNTRIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCountryId(c.id)}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition sm:text-sm",
                        countryId === c.id
                          ? "border-primary bg-primary text-primary-fg shadow-sm"
                          : "border-border bg-bg-soft/60 text-fg hover:border-primary/50",
                      )}
                    >
                      <Globe2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{c.label}</span>
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      {countryId === "ca"
                        ? "Province / Territory"
                        : countryId === "uk"
                          ? "UK Region"
                          : "State / Territory"}
                    </Label>
                    <select
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      className="flex h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-fg"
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
                      {country.postalLabel}
                    </Label>
                    <Input
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder={country.postalPlaceholder}
                      className="h-10 rounded-xl"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Step 2: Type of Work */}
            <Card className="comic-panel bg-surface">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Briefcase className="h-5 w-5 text-primary" />
                  2. Type of Work / Field
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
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
              </CardContent>
            </Card>

            {/* Step 3: Live Auto-Matched Closest Hosts & 4-Week Pay Breakdown */}
            <Card className="comic-panel border-primary/25 bg-surface">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Search className="h-5 w-5 text-primary" />
                    3. Closest Matched Hosts Near{" "}
                    {postalCode.trim() ? `${postalCode.trim()}, ` : ""}
                    {region}
                  </CardTitle>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    Live Auto-Search · {matches.length} top matches
                  </span>
                </div>
                <p className="text-xs text-fg-muted">
                  Sorted by closest proximity &amp; role fit for{" "}
                  <strong>{activeField.label}</strong>. Click any company to set
                  it as your #1 target host.
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {matches.map((match, idx) => {
                  const isPicked = activeHost?.id === match.id;
                  return (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() => setSelectedHostId(match.id)}
                      className={cn(
                        "w-full rounded-2xl border p-4 text-left transition",
                        isPicked
                          ? "border-primary bg-primary-soft/45 ring-1 ring-primary/30"
                          : "border-border bg-bg-soft/35 hover:border-primary/40",
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface text-xs font-extrabold text-primary shadow-xs">
                              #{idx + 1}
                            </span>
                            <h3 className="font-display text-base font-bold text-fg">
                              {match.company}
                            </h3>
                            <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                              {match.badge}
                            </span>
                            {isPicked ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                Selected target
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs font-medium text-fg">
                            {match.roleTitle} · {match.workMode}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-muted">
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
                          <p className="text-[10px] text-emerald-700">
                            8 hrs/day · 160 hrs
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}

                {activeHost ? (
                  <div className="rounded-2xl border border-border bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-4 text-white">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
                        <TrendingUp className="h-4 w-4" />
                        Estimated Earnings Breakdown · {activeHost.company}
                      </p>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold">
                        <Clock className="h-3 w-3" />
                        Avg. 8 hours / day
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-3 text-center sm:text-left">
                      <div className="rounded-xl bg-white/10 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-slate-300">
                          Est. Hourly Pay
                        </p>
                        <p className="mt-0.5 font-display text-lg font-bold sm:text-xl">
                          ${activeHost.hourlyUsd.toFixed(2)}/hr
                        </p>
                      </div>
                      <div className="rounded-xl bg-emerald-500/20 p-2.5 ring-1 ring-emerald-400/40">
                        <p className="text-[10px] uppercase tracking-wider text-emerald-200">
                          4-Week Total (160h)
                        </p>
                        <p className="mt-0.5 font-display text-lg font-bold text-emerald-300 sm:text-xl">
                          {formatUsd(activeHost.fourWeekTotalUsd)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white/10 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-slate-300">
                          {hasEightWeek ? "8-Week Active (320h)" : "8-Week Potential"}
                        </p>
                        <p className="mt-0.5 font-display text-lg font-bold sm:text-xl">
                          {formatUsd(activeHost.eightWeekTotalUsd)}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {/* Step 4: Juicy Optional Add-Ons */}
            <Card className="comic-panel bg-surface">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Sparkles className="h-5 w-5 text-primary" />
                    4. Upgrade Your Placement (Optional Add-Ons)
                  </CardTitle>
                  <span className="text-xs font-bold text-primary">
                    {selectedAddons.length > 0
                      ? `+${formatUsd(addonsTotalUsd)} selected`
                      : "Base $750"}
                  </span>
                </div>
                <p className="text-xs text-fg-muted">
                  Stack high-ROI upgrades to prioritize Fortune 500 hosts, double
                  to 8 weeks, fast-track placement in 72 hours, or unlock return
                  offer coaching.
                </p>
              </CardHeader>
              <CardContent>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {INTERNSHIP_EXTRAS.map((extra) => {
                    const checked = selectedAddonIds.includes(extra.id);
                    return (
                      <button
                        key={extra.id}
                        type="button"
                        onClick={() => toggleAddon(extra.id)}
                        className={cn(
                          "flex flex-col justify-between rounded-2xl border p-3.5 text-left transition",
                          checked
                            ? "border-primary bg-primary-soft/50 ring-1 ring-primary/30"
                            : "border-border bg-bg-soft/40 hover:border-primary/40",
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
              </CardContent>
            </Card>
          </div>

          {/* Right 5 cols: Sticky Live Price Summary + Checkout */}
          <div className="space-y-4 lg:sticky lg:top-24 lg:col-span-5">
            <Card className="comic-panel border-primary/25 bg-surface">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Your Placement Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs sm:text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-fg-muted">Location</span>
                  <span className="text-right font-semibold text-fg">
                    {region}, {country.flag}
                    {postalCode.trim() ? ` (${postalCode.trim()})` : ""}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-fg-muted">Work Track</span>
                  <span className="text-right font-semibold text-fg">
                    {activeField.label}
                  </span>
                </div>
                {activeHost ? (
                  <div className="flex justify-between gap-2">
                    <span className="text-fg-muted">Priority Target</span>
                    <span className="text-right font-semibold text-primary">
                      {activeHost.company} (~{activeHost.distanceValue}{" "}
                      {activeHost.distanceUnit})
                    </span>
                  </div>
                ) : null}

                <div className="my-2 border-t border-border pt-2.5 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-fg-muted">Base Internship Placement</span>
                    <span className="font-semibold text-fg">
                      {formatUsd(INTERNSHIP_FLAT_USD)}
                    </span>
                  </div>
                  {selectedAddons.map((a) => (
                    <div key={a.id} className="flex justify-between gap-2 text-xs">
                      <span className="text-fg-muted">+ {a.label}</span>
                      <span className="shrink-0 font-semibold text-fg">
                        +{formatUsd(a.priceUsd)}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-baseline justify-between border-t border-border pt-2">
                    <span className="font-bold text-fg">Total Due</span>
                    <span className="font-display text-2xl font-extrabold text-fg">
                      {formatUsd(totalPriceUsd)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <CheckoutForm
              product={product}
              totalPriceUsd={totalPriceUsd}
              selectedAddons={selectedAddons}
              serviceSummary={serviceSummary}
            />
          </div>
        </div>
      </div>
    </Shell>
  );
}
