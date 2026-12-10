import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Cpu,
  EyeOff,
  FileText,
  GraduationCap,
  KeyRound,
  Lock,
  Package,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Trophy,
  Wrench,
  X,
} from "lucide-react";
import {
  CATEGORIES,
  searchProducts,
  type ProductCategory,
} from "@/lib/data/catalog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn, formatUsd } from "@/lib/utils";
import { HiddenMacStage } from "@/components/home/hiddenmac-stage";

const CAT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  all: Sparkles,
  sat: GraduationCap,
  act: BookOpen,
  gmat: GraduationCap,
  gre: BookOpen,
  proctoring: Shield,
  contests: Trophy,
  tools: Wrench,
  bundle: Package,
  research: FileText,
  internship: Briefcase,
};

const SECTION_BY_CAT: Record<string, string> = {
  all: "section-products",
  sat: "section-sat",
  act: "section-act",
  gmat: "section-gmat",
  gre: "section-gre",
  proctoring: "section-proctoring",
  contests: "section-contests",
  tools: "section-tools",
  bundle: "section-bundle",
  research: "section-research",
  internship: "section-internships",
};

const CORE_CATS = CATEGORIES.filter(
  (c) => c.id !== "research" && c.id !== "internship",
);
const SERVICE_CATS = CATEGORIES.filter(
  (c) => c.id === "research" || c.id === "internship",
);

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  el.classList.add(
    "ring-2",
    "ring-primary/35",
    "ring-offset-4",
    "ring-offset-bg",
    "rounded-2xl",
  );
  window.setTimeout(() => {
    el.classList.remove(
      "ring-2",
      "ring-primary/35",
      "ring-offset-4",
      "ring-offset-bg",
      "rounded-2xl",
    );
  }, 1300);
}

export function HeroSearch() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ProductCategory | "all">("all");

  const results = useMemo(() => {
    let list = searchProducts(query);
    if (
      category !== "all" &&
      category !== "research" &&
      category !== "internship"
    ) {
      list = list.filter((p) => p.category === category);
    }
    return list;
  }, [query, category]);

  function selectCategory(id: ProductCategory | "all") {
    setCategory(id);
    const target = SECTION_BY_CAT[id] ?? "section-products";
    window.requestAnimationFrame(() => {
      window.setTimeout(() => scrollToSection(target), 40);
    });
  }

  function onSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (results[0]) {
      scrollToSection("section-products");
    }
  }

  return (
    <section id="catalog" className="relative scroll-mt-24 overflow-hidden">
      {/* Built-in seamless stealth hero decorations blending directly into the page background */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px] overflow-hidden"
        aria-hidden
      >
        <div className="stealth-ring stealth-ring-a" />
        <div className="stealth-ring stealth-ring-b" />
        <div className="stealth-scan-line" />
        <div className="absolute left-[8%] top-12 hidden items-center gap-1.5 rounded-full border border-indigo-200/70 bg-white/60 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-indigo-600/80 backdrop-blur-sm xl:inline-flex stealth-float-slow">
          <Lock className="h-3 w-3" />
          HOST-BOUNDARY: SEALED
        </div>
        <div className="absolute right-[6%] top-8 hidden items-center gap-1.5 rounded-full border border-sky-200/70 bg-white/60 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-sky-700/80 backdrop-blur-sm xl:inline-flex stealth-float-delayed">
          <EyeOff className="h-3 w-3" />
          VM-ARTIFACTS: ZERO
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Seamless Split Hero: 3D Tethered Orbit on LEFT, Title + Description + Stealth Specs on RIGHT */}
        <div className="grid items-center gap-6 py-2 lg:grid-cols-12 lg:gap-8 lg:py-4">
          {/* LEFT: Seamless 3D HiddenMac Orbit floating directly into the page background */}
          <div className="min-w-0 lg:col-span-7">
            <HiddenMacStage />
          </div>

          {/* RIGHT: Editorial Title, Description, Animated Stealth Highlights & Actions */}
          <div className="min-w-0 space-y-5 lg:col-span-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="comic-sticker inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                HiddenMac Stealth Engine
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3 w-3" />
                Host Invisible
              </span>
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-fg sm:text-4xl lg:text-[2.55rem] lg:leading-[1.1]">
                Invisible isolation for{" "}
                <span className="bg-gradient-to-r from-primary via-indigo-500 to-sky-500 bg-clip-text text-transparent">
                  every exam &amp; proctor
                </span>
              </h1>
              <p className="text-sm leading-relaxed text-fg-muted sm:text-[15px]">
                HiddenMac hooks SAT Bluebook, ACT, LockDown Browser, Honorlock,
                Proctorio, Examplify, and Safe Exam Browser inside a sealed
                guest machine — keeping your real host completely outside their
                reach.
              </p>
            </div>

            {/* Animated stealth telemetry cards */}
            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  icon: EyeOff,
                  label: "Zero-trace host",
                  detail: "Cursor & AI stay outside VM",
                },
                {
                  icon: Cpu,
                  label: "Native hardware",
                  detail: "Apple Silicon & Windows ready",
                },
                {
                  icon: KeyRound,
                  label: "Instant auth key",
                  detail: "48-hex key issued on checkout",
                },
                {
                  icon: Shield,
                  label: "30+ proctors",
                  detail: "One unified stealth architecture",
                },
              ].map((spec) => (
                <div
                  key={spec.label}
                  className="group rounded-2xl border border-slate-200/85 bg-white/75 p-3 shadow-xs backdrop-blur-md transition hover:border-primary/35 hover:bg-white"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary transition group-hover:scale-105">
                      <spec.icon className="h-3.5 w-3.5" />
                    </span>
                    <p className="text-xs font-bold text-fg">{spec.label}</p>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-fg-muted">
                    {spec.detail}
                  </p>
                </div>
              ))}
            </div>

            {/* Primary CTA actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                type="button"
                size="lg"
                className="btn-comic flex-1 sm:flex-none"
                onClick={() => scrollToSection("section-products")}
              >
                Explore pathways
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Link to="/activate" search={{ session_id: undefined }}>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  className="bg-white/85 backdrop-blur-sm"
                >
                  <KeyRound className="h-4 w-4 text-primary" />
                  Activate key
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Sleek lower deck: Live Cursor Demo + Instant Search & Category Launcher */}
        <div className="comic-panel mt-6 bg-white/85 p-4 backdrop-blur-md sm:p-6">
          <div className="grid items-start gap-5 lg:grid-cols-12">
            {/* Left: Live Cursor Demo */}
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-800/90 px-3.5 py-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-200">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" />
                    Stealth Cursor Demo
                  </span>
                  <span className="text-[11px] font-semibold text-sky-300">
                    1=A · 2=B · 3=C · 4=D
                  </span>
                </div>
                <video
                  className="aspect-video w-full bg-black object-cover"
                  src="/media/hiddenmac-cursor.mp4"
                  controls
                  playsInline
                  muted
                  loop
                  autoPlay
                  preload="metadata"
                />
              </div>
            </div>

            {/* Right: Instant Search + Pathway & Service Chips */}
            <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
              <div>
                <label
                  htmlFor="hero-product-search"
                  className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-muted"
                >
                  Quick find
                </label>
                <form className="relative" onSubmit={onSearchSubmit}>
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <Input
                    id="hero-product-search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search SAT, ACT, GRE, LockDown, Honorlock, USACO…"
                    className="h-11 bg-surface pl-10 pr-9 text-sm shadow-xs"
                    aria-label="Search products"
                  />
                  {query ? (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="Clear search"
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-muted hover:text-fg"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}
                </form>

                {query.trim() ? (
                  <div className="mt-2.5 overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
                    {results.length === 0 ? (
                      <p className="px-3.5 py-3 text-xs text-fg-muted">
                        No matching products for &ldquo;{query}&rdquo;.
                      </p>
                    ) : (
                      <ul className="divide-y divide-border/70">
                        {results.slice(0, 5).map((p) => (
                          <li key={p.id}>
                            <Link
                              to="/products/$slug"
                              params={{ slug: p.slug }}
                              className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm transition hover:bg-primary-soft/50"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-fg">
                                  {p.name}
                                </p>
                                <p className="truncate text-xs text-fg-muted">
                                  {p.shortDescription}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="font-bold text-primary">
                                  {formatUsd(p.priceUsd)}
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 text-muted" />
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Categories */}
              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                  Exam pathways &amp; tools
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CORE_CATS.map((cat) => {
                    const Icon = CAT_ICONS[cat.id] ?? Sparkles;
                    const active = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => selectCategory(cat.id)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors sm:text-[13px]",
                          active
                            ? "border-primary bg-primary text-primary-fg shadow-xs"
                            : "border-border bg-surface text-fg-muted hover:border-primary/40 hover:text-primary",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Services */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                    Services
                  </span>
                  {SERVICE_CATS.map((cat) => {
                    const Icon = CAT_ICONS[cat.id] ?? Sparkles;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setCategory(cat.id);
                          scrollToSection(SECTION_BY_CAT[cat.id]!);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg-soft/70 px-3 py-1.5 text-xs font-semibold text-fg transition hover:border-primary/40 hover:bg-primary-soft hover:text-primary"
                      >
                        <Icon className="h-3.5 w-3.5 text-primary" />
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => scrollToSection("section-products")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  Browse catalog
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
