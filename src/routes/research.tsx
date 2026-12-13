import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  FileCheck2,
  GraduationCap,
  ShieldCheck,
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
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CheckoutForm } from "@/components/checkout/checkout-form";

export const Route = createFileRoute("/research")({
  component: ResearchPage,
  head: () => ({
    meta: [
      {
        title: "Guaranteed Research Paper Publication from $750 — ExamHub.shop",
      },
      {
        name: "description",
        content:
          "Executive research paper authoring & guaranteed publication starting at $750. Step-by-step publisher selection, complimentary Turnitin & formatting verification, and live order tracking.",
      },
    ],
  }),
});

const WIZARD_STEPS = [
  { num: 1, label: "Field & Topic" },
  { num: 2, label: "Target Publisher" },
  { num: 3, label: "Verification & Boosters" },
  { num: 4, label: "Sign & Pay" },
] as const;

function ResearchPage() {
  const { isAdmin } = Route.useRouteContext();
  const product = getProductBySlug("research")!;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [subject, setSubject] = useState<string>(RESEARCH_SUBJECTS[0]);
  const [platformId, setPlatformId] = useState<string>(RESEARCH_PLATFORMS[0].id);
  const [topicTitle, setTopicTitle] = useState<string>("");
  // Free Turnitin + AI-Zero Verification Pack ($0) auto-selected by default
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([
    "plagiarism-report",
  ]);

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

  const paidAddonsCount = useMemo(
    () => selectedAddons.filter((a) => a.priceUsd > 0).length,
    [selectedAddons],
  );

  const addonsTotalUsd = useMemo(
    () => selectedAddons.reduce((sum, a) => sum + a.priceUsd, 0),
    [selectedAddons],
  );

  const totalPriceUsd = RESEARCH_BASE_USD + addonsTotalUsd;

  const serviceSummary = useMemo(() => {
    return [
      `Discipline: ${subject}`,
      `Target Publisher: ${activePlatform.label} (${activePlatform.tier} · ${activePlatform.turnaround})`,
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
            <span>Guaranteed Publication · IEEE · Springer · Elsevier · ACM</span>
            <span>·</span>
            <span>Base {formatUsd(RESEARCH_BASE_USD)} · Free Verification Pack</span>
          </div>
          <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl">
            Guaranteed Research Paper Publication
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">
            Full-lifecycle academic research authoring, peer-review formatting,
            and guaranteed publication support on leading indexed platforms —
            complete with complimentary Turnitin verification (`$0`) and a
            private live milestone tracking portal.
          </p>
        </div>

        {/* Clean Step-by-Step Progress Bar */}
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

        {/* STEP 1: Discipline & Working Topic */}
        {step === 1 ? (
          <div key="res-step-1" className="animate-wizard-step">
            <Card className="border-border bg-surface shadow-xs">
              <CardContent className="space-y-6 p-5 sm:p-7">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-lg font-bold text-fg sm:text-xl">
                    <GraduationCap className="h-5 w-5 text-slate-900" />
                    1. Academic Field &amp; Research Focus
                  </h2>
                  <p className="mt-1 text-xs text-fg-muted sm:text-sm">
                    Select your subject discipline and optionally provide a
                    working title or topic focus (our specialists can also
                    propose high-acceptance topics for you).
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {RESEARCH_SUBJECTS.slice(0, 15).map((s) => {
                    const active = s === subject;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSubject(s)}
                        className={cn(
                          "rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition",
                          active
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-border bg-surface text-fg hover:border-slate-400",
                        )}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>

                <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      All Disciplines Dropdown
                    </Label>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="flex h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-fg"
                    >
                      {RESEARCH_SUBJECTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center justify-between text-xs font-semibold">
                      <span>Working Topic / Title</span>
                      <span className="font-normal text-muted">Optional</span>
                    </Label>
                    <Input
                      value={topicTitle}
                      onChange={(e) => setTopicTitle(e.target.value)}
                      placeholder="e.g. Efficient LLM quantization for edge inference"
                      className="h-11 rounded-xl"
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-border pt-4">
                  <Button
                    type="button"
                    size="lg"
                    className="w-full bg-slate-900 text-white hover:bg-slate-800 sm:w-auto"
                    onClick={() => goToStep(2)}
                  >
                    Choose Target Publication Platform
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {/* STEP 2: Target Publication Platform */}
        {step === 2 ? (
          <div key="res-step-2" className="animate-wizard-step">
            <Card className="border-border bg-surface shadow-xs">
              <CardContent className="space-y-5 p-5 sm:p-7">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                    Guaranteed Indexed Publication
                  </p>
                  <h2 className="mt-0.5 flex items-center gap-2 font-display text-lg font-bold text-fg sm:text-xl">
                    <BookOpen className="h-5 w-5 text-slate-900" />
                    2. Select Your Target Publisher for {subject}
                  </h2>
                  <p className="mt-0.5 text-xs text-fg-muted sm:text-sm">
                    Pick the indexing venue where you want your manuscript
                    formatted, submitted, and published.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {RESEARCH_PLATFORMS.map((p) => {
                    const active = p.id === platformId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPlatformId(p.id)}
                        className={cn(
                          "rounded-xl border p-4 text-left transition",
                          active
                            ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900/15"
                            : "border-border bg-surface hover:border-slate-400",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-base font-bold text-fg">
                            {p.label}
                          </span>
                          <span
                            className={cn(
                              "rounded-md px-2 py-0.5 text-[10px] font-semibold",
                              active
                                ? "bg-slate-900 text-white"
                                : "bg-slate-100 text-slate-700",
                            )}
                          >
                            {p.turnaround}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-fg-muted">{p.tier}</p>
                      </button>
                    );
                  })}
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
                    Continue to Verification &amp; Boosters
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null}

        {/* STEP 3: Free Auto-Selected Verification Pack ($0) + Paid Publication Boosters */}
        {step === 3 ? (
          <div key="res-step-3" className="animate-wizard-step">
            <Card className="border-border bg-surface shadow-xs">
              <CardContent className="space-y-5 p-5 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-fg sm:text-xl">
                      3. Verification Pack &amp; Publication Boosters
                    </h2>
                    <p className="mt-0.5 text-xs text-fg-muted sm:text-sm">
                      Base package is {formatUsd(RESEARCH_BASE_USD)}. Turnitin &amp;
                      formatting verification is included free ($0) and auto-selected.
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

                {/* #1 Top Slot: FREE ($0) Auto-Selected Verification Pack */}
                {(() => {
                  const topOpt = RESEARCH_OPTIONS[0]!;
                  const checked = selectedAddonIds.includes(topOpt.id);
                  return (
                    <button
                      type="button"
                      onClick={() => toggleAddon(topOpt.id)}
                      className={cn(
                        "w-full rounded-2xl border-2 p-4 text-left transition",
                        checked
                          ? "border-slate-900 bg-slate-50"
                          : "border-border bg-surface hover:border-slate-400",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                            <Award className="h-5 w-5" />
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display text-base font-bold text-fg">
                                {topOpt.label}
                              </span>
                              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                                Included Free · $0
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-fg-muted sm:text-sm">
                              {topOpt.description}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-2">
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

                {/* Paid Research Boosters */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {RESEARCH_OPTIONS.slice(1).map((opt) => {
                    const checked = selectedAddonIds.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleAddon(opt.id)}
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
                              {opt.label}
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
                            {opt.description}
                          </p>
                        </div>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-fg">
                            +{formatUsd(opt.priceUsd)}
                          </span>
                          {opt.badge ? (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              {opt.badge}
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-border bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="text-fg-muted">
                      Base ({formatUsd(RESEARCH_BASE_USD)}) + Verification ($0)
                      {paidAddonsCount > 0
                        ? ` + ${paidAddonsCount} paid booster${paidAddonsCount === 1 ? "" : "s"} (+${formatUsd(addonsTotalUsd)})`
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

        {/* STEP 4: Final Summary, Login Gate, Digital Signature, Service ToS & Payment */}
        {step === 4 ? (
          <div key="res-step-4" className="animate-wizard-step space-y-5">
            <Card className="border-border bg-surface shadow-xs">
              <CardContent className="space-y-3 p-5 text-xs sm:p-6 sm:text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-lg font-bold text-fg">
                    <ShieldCheck className="h-5 w-5 text-slate-900" />
                    Publication Order Summary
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
                      Academic Field
                    </p>
                    <p className="font-semibold text-fg">{subject}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Target Publisher
                    </p>
                    <p className="font-semibold text-fg">
                      {activePlatform.label} ({activePlatform.turnaround})
                    </p>
                  </div>
                  {topicTitle.trim() ? (
                    <div className="sm:col-span-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        Working Topic
                      </p>
                      <p className="font-semibold text-fg">{topicTitle.trim()}</p>
                    </div>
                  ) : null}
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Tracking &amp; Proof
                    </p>
                    <p className="font-semibold text-emerald-700">
                      Private Live /progress Portal + Official Service Receipt
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Total Due
                    </p>
                    <p className="font-display text-lg font-extrabold text-fg">
                      {formatUsd(totalPriceUsd)}{" "}
                      <span className="text-xs font-normal text-fg-muted">
                        (Base {formatUsd(RESEARCH_BASE_USD)} +{" "}
                        {formatUsd(addonsTotalUsd)} boosters)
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

            <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 text-xs text-fg-muted">
              <span className="flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-slate-900" />
                Already placed an order?
              </span>
              <Link to="/orders" className="font-semibold text-fg hover:underline">
                View Orders &amp; Tracking →
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </Shell>
  );
}
