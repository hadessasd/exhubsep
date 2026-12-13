import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BookOpen,
  Check,
  FileCheck2,
  GraduationCap,
  Layers,
  Sparkles,
} from "lucide-react";
import { Shell } from "@/components/layout/shell";
import {
  RESEARCH_BASE_USD,
  RESEARCH_OPTIONS,
  RESEARCH_PLATFORMS,
  RESEARCH_SUBJECTS,
  getProductBySlug,
} from "@/lib/data/catalog";
import { cn, formatUsd } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckoutForm } from "@/components/checkout/checkout-form";

export const Route = createFileRoute("/research")({
  component: ResearchPage,
  head: () => ({
    meta: [
      {
        title: "Guaranteed Research Paper Publication from $750 — ExamHub",
      },
      {
        name: "description",
        content:
          "Guaranteed research paper authorship and publication support starting at $750. Choose IEEE, Springer, Elsevier, ACM, or PubMed, stack premium add-ons, and track live progress.",
      },
    ],
  }),
});

function ResearchPage() {
  const { isAdmin } = Route.useRouteContext();
  const product = getProductBySlug("research")!;

  const [subject, setSubject] = useState<string>(RESEARCH_SUBJECTS[0]);
  const [platformId, setPlatformId] = useState<string>(RESEARCH_PLATFORMS[0].id);
  const [topicTitle, setTopicTitle] = useState<string>("");
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);

  const activePlatform = useMemo(
    () =>
      RESEARCH_PLATFORMS.find((p) => p.id === platformId) ||
      RESEARCH_PLATFORMS[0],
    [platformId],
  );

  const selectedAddons = useMemo(
    () =>
      RESEARCH_OPTIONS.filter((o) => selectedAddonIds.includes(o.id)).map(
        (o) => ({
          id: o.id,
          label: o.label,
          priceUsd: o.priceUsd,
        }),
      ),
    [selectedAddonIds],
  );

  const addonsTotalUsd = useMemo(
    () => selectedAddons.reduce((sum, a) => sum + a.priceUsd, 0),
    [selectedAddons],
  );

  const totalPriceUsd = RESEARCH_BASE_USD + addonsTotalUsd;

  const serviceSummary = useMemo(() => {
    return [
      `Discipline: ${subject}`,
      `Target Platform: ${activePlatform.label} (${activePlatform.tier})`,
      topicTitle.trim() ? `Working Topic: ${topicTitle.trim()}` : null,
    ]
      .filter(Boolean)
      .join(" | ");
  }, [subject, activePlatform, topicTitle]);

  useEffect(() => {
    try {
      localStorage.setItem(
        "examhub.last_checkout",
        JSON.stringify({
          productId: "research",
          name: "Research paper publication",
          priceUsd: totalPriceUsd,
          at: Date.now(),
        }),
      );
      document.cookie = `examhub_last_product=research; path=/; max-age=${30 * 86400}; SameSite=Lax`;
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
        {/* Hero */}
        <div className="mb-8 rounded-3xl border border-border bg-gradient-to-br from-primary-soft/60 via-surface to-surface p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent">Guaranteed Publication</Badge>
            <Badge variant="outline">IEEE · Springer · Elsevier · ACM · PubMed</Badge>
            <Badge variant="outline">Base {formatUsd(RESEARCH_BASE_USD)}</Badge>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
            Research Paper Authoring &amp; Guaranteed Publication
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-fg-muted sm:text-base">
            Start from our {formatUsd(RESEARCH_BASE_USD)} core manuscript package,
            pick your academic discipline and guaranteed target publisher, and
            customize with Q1/Q2 journal targeting, empirical data analysis,
            7-day express delivery, and unlimited peer-review revisions. Every
            order unlocks a private live tracking link.
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border/80 bg-surface/90 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Starting Base Package
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-fg">
                {formatUsd(RESEARCH_BASE_USD)}
              </p>
              <p className="text-xs text-fg-muted">Original manuscript + formatting</p>
            </div>
            <div className="rounded-2xl border border-border/80 bg-surface/90 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Target Publisher
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-primary">
                {activePlatform.label}
              </p>
              <p className="text-xs text-fg-muted">
                Est. turnaround {activePlatform.turnaround}
              </p>
            </div>
            <div className="rounded-2xl border border-border/80 bg-surface/90 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Live Order Tracking
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700">
                Included
              </p>
              <p className="text-xs text-fg-muted">
                Real-time milestone portal + verified receipt
              </p>
            </div>
          </div>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Left 7 cols */}
          <div className="space-y-6 lg:col-span-7">
            {/* Step 1: Subject & Working Title */}
            <Card className="comic-panel bg-surface">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <GraduationCap className="h-5 w-5 text-primary" />
                  1. Academic Discipline &amp; Topic
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Subject / Field</Label>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="flex h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-fg"
                    >
                      {RESEARCH_SUBJECTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Working Topic / Idea (optional)
                    </Label>
                    <Input
                      value={topicTitle}
                      onChange={(e) => setTopicTitle(e.target.value)}
                      placeholder="e.g. Transformer compression on edge GPUs"
                      className="h-10 rounded-xl"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Step 2: Target Publication Platform */}
            <Card className="comic-panel bg-surface">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <BookOpen className="h-5 w-5 text-primary" />
                  2. Guaranteed Target Publication Platform
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {RESEARCH_PLATFORMS.map((p) => {
                    const active = p.id === platformId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPlatformId(p.id)}
                        className={cn(
                          "rounded-2xl border p-3.5 text-left transition",
                          active
                            ? "border-primary bg-primary-soft/50 ring-1 ring-primary/30"
                            : "border-border bg-bg-soft/40 hover:border-primary/40",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-fg">
                            {p.label}
                          </span>
                          <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-primary">
                            {p.turnaround}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-fg-muted">{p.tier}</p>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Step 3: Juicy Add-Ons */}
            <Card className="comic-panel bg-surface">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Sparkles className="h-5 w-5 text-primary" />
                    3. Publication Boosters &amp; Add-Ons
                  </CardTitle>
                  <span className="text-xs font-bold text-primary">
                    {selectedAddons.length > 0
                      ? `+${formatUsd(addonsTotalUsd)} selected`
                      : "Base $750"}
                  </span>
                </div>
                <p className="text-xs text-fg-muted">
                  Customize your paper for Q1/Q2 journals, reproducible Python/R
                  experiments, Turnitin &amp; AI-Zero certificates, or 7-day
                  express turnaround.
                </p>
              </CardHeader>
              <CardContent>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {RESEARCH_OPTIONS.map((opt) => {
                    const checked = selectedAddonIds.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleAddon(opt.id)}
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
                              {opt.label}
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
                            {opt.description}
                          </p>
                        </div>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-extrabold text-primary">
                            +{formatUsd(opt.priceUsd)}
                          </span>
                          {opt.badge ? (
                            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
                              {opt.badge}
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card className="bg-surface/90">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs text-fg-muted sm:text-sm">
                <span className="flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 text-primary" />
                  Already placed a research order?
                </span>
                <div className="flex items-center gap-3">
                  <Link
                    to="/orders"
                    className="font-semibold text-primary hover:underline"
                  >
                    View Orders &amp; Tracking Links →
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right 5 cols: Sticky Summary + Checkout */}
          <div className="space-y-4 lg:sticky lg:top-24 lg:col-span-5">
            <Card className="comic-panel border-primary/25 bg-surface">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Layers className="h-4 w-4 text-primary" />
                  Your Publication Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs sm:text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-fg-muted">Discipline</span>
                  <span className="text-right font-semibold text-fg">{subject}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-fg-muted">Target Publisher</span>
                  <span className="text-right font-semibold text-primary">
                    {activePlatform.label}
                  </span>
                </div>
                {topicTitle.trim() ? (
                  <div className="flex justify-between gap-2">
                    <span className="text-fg-muted">Topic</span>
                    <span className="max-w-[200px] truncate text-right font-semibold text-fg">
                      {topicTitle.trim()}
                    </span>
                  </div>
                ) : null}

                <div className="my-2 border-t border-border pt-2.5 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-fg-muted">Base Research Paper Package</span>
                    <span className="font-semibold text-fg">
                      {formatUsd(RESEARCH_BASE_USD)}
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
