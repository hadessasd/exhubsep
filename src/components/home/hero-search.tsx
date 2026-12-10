import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  FileText,
  GraduationCap,
  Package,
  Search,
  Shield,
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
import { Badge } from "@/components/ui/badge";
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
  el.classList.add("ring-2", "ring-primary/35", "ring-offset-4", "ring-offset-bg", "rounded-2xl");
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
    <section id="catalog" className="scroll-mt-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="comic-panel relative overflow-hidden bg-surface/95 p-4 sm:p-7 lg:p-8">
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-accent/10 blur-3xl" />

          <div className="relative space-y-6">
            {/* Clean executive hero header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="comic-sticker">HiddenMac Engine</span>
                  <Badge variant="outline" className="border-border bg-bg-soft/70 text-[11px] font-semibold text-fg-muted">
                    macOS &amp; Windows
                  </Badge>
                  <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-700">
                    Instant Auth Key
                  </Badge>
                </div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl lg:text-4xl">
                  Isolated exam pathways &amp; universal proctor stack
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-fg-muted sm:text-[15px]">
                  Every exam app runs inside a physically separated machine while your host stays outside. Choose a pathway below or search across all tools.
                </p>
              </div>
            </div>

            {/* 3D Tethered Orbital Constellation */}
            <HiddenMacStage />

            {/* Balanced lower deck: Live Cursor Demo + Instant Search & Pathways */}
            <div className="grid items-start gap-5 pt-1 lg:grid-cols-12">
              {/* Left: Live Cursor Demo */}
              <div className="lg:col-span-5">
                <div className="overflow-hidden rounded-2xl border border-border bg-[#070b16] shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-800/80 px-3.5 py-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                      Live Cursor Signal
                    </span>
                    <span className="text-[11px] font-medium text-sky-300">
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
              <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-border/80 bg-bg/65 p-4 sm:p-5 lg:col-span-7">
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

                  {/* Live inline search results */}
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

                {/* Main product categories */}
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
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-fg transition hover:border-primary/40 hover:bg-primary-soft hover:text-primary"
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
      </div>
    </section>
  );
}
