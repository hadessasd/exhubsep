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
  Lock,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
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
  research: "section-research",
  internship: "section-internships",
};

const HIDDEN_HOME_CATS = new Set(["contests", "tools", "bundle"]);

const CORE_CATS = CATEGORIES.filter(
  (c) =>
    c.id !== "research" &&
    c.id !== "internship" &&
    !HIDDEN_HOME_CATS.has(c.id),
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
    let list = searchProducts(query).filter(
      (p) => !HIDDEN_HOME_CATS.has(p.category),
    );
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
      {/* Seamless built-in stealth decorations blending into light page background */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[620px] overflow-hidden"
        aria-hidden
      >
        <div className="stealth-ring stealth-ring-a" />
        <div className="stealth-ring stealth-ring-b" />
        <div className="stealth-scan-line" />
        <div className="absolute left-[4%] top-6 hidden items-center gap-1.5 rounded-full border border-indigo-200/70 bg-white/65 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-indigo-600/80 backdrop-blur-sm 2xl:inline-flex stealth-float-slow">
          <Lock className="h-3 w-3" />
          HOST-BOUNDARY: SEALED
        </div>
        <div className="absolute right-[4%] top-6 hidden items-center gap-1.5 rounded-full border border-sky-200/70 bg-white/65 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider text-sky-700/80 backdrop-blur-sm 2xl:inline-flex stealth-float-delayed">
          <EyeOff className="h-3 w-3" />
          VM-ARTIFACTS: ZERO
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Wider Split Hero: 3-Orbit 3D Stage on LEFT (8 cols), Title + Description + Stealth Cards on RIGHT (4 cols) */}
        <div className="grid items-center gap-6 py-2 lg:grid-cols-12 lg:gap-8 lg:py-4">
          <div className="min-w-0 lg:col-span-8">
            <HiddenMacStage />
          </div>

          <div className="min-w-0 space-y-5 lg:col-span-4">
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
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-fg sm:text-4xl lg:text-[2.35rem] lg:leading-[1.12]">
                Invisible isolation for{" "}
                <span className="bg-gradient-to-r from-primary via-indigo-500 to-sky-500 bg-clip-text text-transparent">
                  every exam &amp; proctor
                </span>
              </h1>
              <p className="text-sm leading-relaxed text-fg-muted sm:text-[15px]">
                HiddenMac runs SAT, ACT, GRE, GMAT, Respondus, Honorlock,
                Proctorio, Safe Exam Browser, Examplify, ProctorU, and 30+
                proctors inside a sealed guest machine while your real host
                stays completely outside.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  icon: EyeOff,
                  label: "Zero-trace host",
                  detail: "Cursor & AI stay outside VM",
                },
                {
                  icon: Cpu,
                  label: "Native speed",
                  detail: "Apple Silicon hardware isolation",
                },
                {
                  icon: Shield,
                  label: "30+ proctors",
                  detail: "One unified stealth engine",
                },
                {
                  icon: Lock,
                  label: "Sealed boundary",
                  detail: "Zero guest VM artifacts",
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

            <div className="pt-1">
              <Button
                type="button"
                size="lg"
                className="btn-comic w-full sm:w-auto"
                onClick={() => scrollToSection("section-products")}
              >
                Explore pathways
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Natural-aspect Cursor Demo Video (1430x428 uncropped) + Clean Search & Pathways */}
      <div className="mx-auto mt-6 max-w-6xl space-y-4 px-4 sm:px-6">
        <div className="comic-panel overflow-hidden bg-white/90 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-bg-soft/60 px-4 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-fg">
              <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
              Stealth Cursor Demo
            </span>
            <span className="text-xs font-semibold text-primary">
              1 finger = A · 2 = B · 3 = C · 4 = D
            </span>
          </div>
          <div className="bg-black">
            <video
              className="block h-auto w-full object-contain"
              controls
              playsInline
              muted
              loop
              autoPlay
              preload="auto"
            >
              <source src="/media/hiddenmac-cursor.mp4" type="video/mp4" />
            </video>
          </div>
        </div>

        <div className="comic-panel bg-white/88 p-4 backdrop-blur-md sm:p-5">
          <div className="grid items-center gap-4 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <form className="relative" onSubmit={onSearchSubmit}>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input
                  id="hero-product-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search SAT, ACT, GRE, GMAT, Proctor…"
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
            </div>

            <div className="flex flex-wrap items-center gap-1.5 lg:col-span-7">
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
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg-soft/80 px-3 py-1.5 text-xs font-semibold text-fg transition hover:border-primary/40 hover:bg-primary-soft hover:text-primary sm:text-[13px]"
                  >
                    <Icon className="h-3.5 w-3.5 text-primary" />
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {query.trim() ? (
            <div className="mt-3 overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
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
      </div>
    </section>
  );
}
