import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/layout/shell";
import { HeroSearch } from "@/components/home/hero-search";
import { ScoreVouches } from "@/components/home/score-vouches";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  PRODUCTS,
  PROCTOR_SOFTWARE_NAMES,
  PROCTOR_WEEKLY_PRICE,
  SUPPORT_TELEGRAM,
  SUPPORT_TELEGRAM_URL,
  getProductsByCategory,
} from "@/lib/data/catalog";
import {
  applyOverride,
  billingCaption,
  packageToProduct,
  usePublicCatalog,
} from "@/lib/catalog-client";
import {
  CategoryShowcaseVideo,
  useCategoryHasShowcaseVideo,
} from "@/components/home/category-showcase-video";
import { Reveal } from "@/components/home/reveal";
import { cn, formatUsd } from "@/lib/utils";
import {
  ArrowRight,
  Briefcase,
  Check,
  FileText,
  GraduationCap,
  Percent,
  Send,
  ShieldCheck,
  Wallet,
  Zap,
} from "lucide-react";

export const Route = createFileRoute("/")({
  component: HomePage,
  head: () => ({
    meta: [
      {
        title:
          "ExamHub | SAT ACT GRE GMAT Prep, LockDown Browser, Honorlock, Proctorio",
      },
      {
        name: "description",
        content:
          "ExamHub: SAT, ACT, GRE & GMAT pathways, Universal Proctor Bypass for LockDown Browser and 30+ tools. Crypto + G2A voucher checkout. Telegram @" +
          SUPPORT_TELEGRAM +
          ".",
      },
    ],
  }),
});

const SECTION_NAV = [
  { id: "section-featured", label: "Featured" },
  { id: "section-hiddenmac", label: "HiddenMac" },
  { id: "section-sat", label: "SAT" },
  { id: "section-act", label: "ACT" },
  { id: "section-gre", label: "GRE" },
  { id: "section-gmat", label: "GMAT" },
  { id: "section-proctoring", label: "Proctor" },
] as const;

function HomePage() {
  useEffect(() => {
    try {
      sessionStorage.removeItem("examhub.just-signed-in");
      sessionStorage.removeItem("examhub.auth-navigating");
    } catch {
      /* ignore */
    }
  }, []);

  const { isAdmin } = Route.useRouteContext();
  const catalog = usePublicCatalog();
  const sat = getProductsByCategory("sat").map((p) =>
    applyOverride(p, catalog.items),
  );
  const act = getProductsByCategory("act").map((p) =>
    applyOverride(p, catalog.items),
  );
  const gmat = getProductsByCategory("gmat").map((p) =>
    applyOverride(p, catalog.items),
  );
  const gre = getProductsByCategory("gre").map((p) =>
    applyOverride(p, catalog.items),
  );
  const jumpNav = [
    ...SECTION_NAV,
    ...catalog.sections.map((s) => ({ id: `section-${s.id}`, label: s.title })),
  ];
  const weekly = PRODUCTS.find((p) => p.id.includes("universal-proctor"));

  return (
    <Shell isAdmin={isAdmin}>
      <div className="pb-16 pt-4 sm:pt-6">
        <HeroSearch />

        {/* Sleek horizontal jump navigation */}
        <nav
          aria-label="Exam sections"
          className="mx-auto mt-6 max-w-6xl px-4 sm:px-6"
        >
          <div className="comic-panel flex items-center gap-1.5 overflow-x-auto bg-surface/95 p-2 [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden">
            <span className="shrink-0 px-2.5 text-[11px] font-bold uppercase tracking-wider text-muted">
              Jump to
            </span>
            {jumpNav.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold text-fg-muted transition hover:bg-primary-soft hover:text-primary sm:text-sm"
              >
                {s.label}
              </a>
            ))}
          </div>
        </nav>

        {/* Featured Premium Services — Prominent Top Spotlight */}
        <section
          id="section-featured"
          className="mx-auto mt-8 max-w-6xl scroll-mt-24 px-4 sm:px-6"
        >
          <Reveal>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-fg-muted">
                  Featured Concierge Programs · ExamHub.shop
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-bold text-fg sm:text-3xl">
                  Guaranteed Career &amp; Academic Placements
                </h2>
                <p className="mt-1 max-w-2xl text-sm text-fg-muted">
                  Guided 4-step placement with complimentary profile upgrades,
                  verified milestones, and private live order tracking.
                </p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {/* Featured Card 1: Guaranteed Paid Internships */}
              <Link to="/internships" className="group block h-full">
                <Card className="h-full overflow-hidden border-slate-900/15 bg-surface shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-slate-900/40 hover:shadow-md">
                  <CardContent className="flex h-full flex-col justify-between gap-5 p-6">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                          <Briefcase className="h-3.5 w-3.5" />
                          Featured · Internships
                        </span>
                        <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                          +1,116% Est. 4-Wk ROI
                        </span>
                      </div>

                      <div>
                        <h3 className="font-display text-xl font-bold text-fg group-hover:text-slate-900 sm:text-2xl">
                          Guaranteed Paid Internships — Starting at $57/hr
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">
                          White-glove 4–8 week placements across the US, Canada,
                          Australia &amp; UK. Work 8 hrs/day to earn an estimated{" "}
                          <strong className="text-fg">$9,120 – $18,240+</strong>.
                          Includes a live nearby employer map, direct insider
                          introductions, and our{" "}
                          <strong className="text-fg">
                            CV &amp; Resume Enhancer + certifications free ($0)
                          </strong>
                          .
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-slate-50 p-3 text-center">
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-muted">
                            Starting Fee
                          </p>
                          <p className="font-display text-base font-extrabold text-fg">
                            $750
                          </p>
                        </div>
                        <div className="border-x border-border">
                          <p className="text-[10px] font-semibold uppercase text-muted">
                            4-Wk Pay (8h/d)
                          </p>
                          <p className="font-display text-base font-extrabold text-emerald-700">
                            $9,120+
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-muted">
                            8-Wk Pay (8h/d)
                          </p>
                          <p className="font-display text-base font-extrabold text-emerald-700">
                            $18,240+
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-border pt-4">
                      <span className="text-xs font-medium text-fg-muted">
                        Live map · Free CV Enhancer · Order tracking
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition group-hover:bg-slate-800 sm:text-sm">
                        Find Nearby Companies
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>

              {/* Featured Card 2: Guaranteed Research Paper Publication */}
              <Link to="/research" className="group block h-full">
                <Card className="h-full overflow-hidden border-slate-900/15 bg-surface shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-slate-900/40 hover:shadow-md">
                  <CardContent className="flex h-full flex-col justify-between gap-5 p-6">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                          <FileText className="h-3.5 w-3.5" />
                          Featured · Research Papers
                        </span>
                        <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                          Guaranteed Publication
                        </span>
                      </div>

                      <div>
                        <h3 className="font-display text-xl font-bold text-fg group-hover:text-slate-900 sm:text-2xl">
                          Guaranteed Research Paper Publication
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">
                          End-to-end original research authoring, empirical data
                          analysis, and guaranteed placement on{" "}
                          <strong className="text-fg">
                            IEEE Xplore, Springer Nature, Elsevier, ACM &amp; PubMed
                          </strong>
                          . Includes complimentary{" "}
                          <strong className="text-fg">
                            Turnitin &amp; formatting verification ($0)
                          </strong>{" "}
                          plus live milestone tracking.
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-slate-50 p-3 text-center">
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-muted">
                            Starting Fee
                          </p>
                          <p className="font-display text-base font-extrabold text-fg">
                            $750
                          </p>
                        </div>
                        <div className="border-x border-border">
                          <p className="text-[10px] font-semibold uppercase text-muted">
                            Indexing
                          </p>
                          <p className="font-display text-base font-extrabold text-fg">
                            Q1 / Q2
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase text-muted">
                            Verification
                          </p>
                          <p className="font-display text-base font-extrabold text-emerald-700">
                            Free ($0)
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-border pt-4">
                      <span className="text-xs font-medium text-fg-muted">
                        4-step builder · Peer-review support · Tracking
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition group-hover:bg-slate-800 sm:text-sm">
                        Configure Paper
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </div>
          </Reveal>
        </section>

        {/* Value pillars */}
        <section className="mx-auto mt-6 max-w-6xl px-4 sm:px-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: ShieldCheck,
                title: "Instant Stripe & crypto",
                body: "Card, Apple Pay, SOL, USDC, ETH, LTC & G2A vouchers",
              },
              {
                icon: Zap,
                title: "Universal proctor",
                body: "One weekly plan for LockDown, Honorlock, Proctorio & 30+",
              },
              {
                icon: Percent,
                title: "Auto auth key",
                body: "48-hex key issued immediately after verified checkout",
              },
              {
                icon: Wallet,
                title: "Instant HiddenMac download",
                body: "Direct HiddenMac package + setup guide on every order",
              },
            ].map((item) => (
              <Card
                key={item.title}
                className="comic-panel card-hover bg-surface/95"
              >
                <CardContent className="flex items-start gap-3 p-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <item.icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-fg">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-fg-muted">
                      {item.body}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Telegram support banner */}
        <div className="mx-auto mt-6 max-w-6xl px-4 sm:px-6">
          <Reveal>
            <a
              href={SUPPORT_TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col items-start justify-between gap-4 rounded-2xl border border-sky-500/30 bg-gradient-to-r from-[#0f172a] via-[#132a4a] to-[#0e7490] px-5 py-4 text-white shadow-md transition hover:shadow-lg sm:flex-row sm:items-center sm:px-6"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
                  <Send className="h-5 w-5 text-sky-200" />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-200/90">
                    Community · Direct Support · Updates
                  </p>
                  <p className="font-display text-lg font-bold sm:text-xl">
                    Telegram · @{SUPPORT_TELEGRAM}
                  </p>
                  <p className="text-xs text-slate-200/85 sm:text-sm">
                    Live activation help, score pathways, and proctor release alerts.
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-slate-900 shadow-sm transition group-hover:translate-x-0.5 sm:text-sm">
                Open Telegram
                <ArrowRight className="h-4 w-4" />
              </span>
            </a>
          </Reveal>
        </div>

        <div className="mt-6">
          <ScoreVouches />
        </div>

        <div id="section-products" className="scroll-mt-24" />

        {/* Exam pathways — compact side video when set + aligned cards */}
        <CatalogBlock
          id="section-sat"
          eyebrow="Exam pathway"
          title="SAT"
          subtitle="Pro & Premium — instant HiddenMac download + auth key"
          logoSrc="/brands/orbit-real/sat.png"
          logoBg="#18181b"
          products={sat}
          showcaseCategory="sat"
          billingLookup={(id) => {
            const ov = catalog.items.find((item) => item.productKey === id);
            return billingCaption(ov?.billingMode, ov?.billingInterval);
          }}
        />

        <CatalogBlock
          id="section-act"
          eyebrow="Exam pathway"
          title="ACT"
          subtitle="Pro & Premium — instant HiddenMac download + auth key"
          logoSrc="/brands/orbit/act.jpg"
          logoBg="#ffffff"
          products={act}
          showcaseCategory="act"
          billingLookup={(id) => {
            const ov = catalog.items.find((item) => item.productKey === id);
            return billingCaption(ov?.billingMode, ov?.billingInterval);
          }}
        />

        <CatalogBlock
          id="section-gre"
          eyebrow="Exam pathway"
          title="GRE"
          subtitle="Standard · Pro · Premium — complete Quant, Verbal & AWA suite"
          logoSrc="/brands/orbit-real/ets.png"
          logoBg="#0d3b4c"
          products={gre}
          showcaseCategory="gre"
          billingLookup={(id) => {
            const ov = catalog.items.find((item) => item.productKey === id);
            return billingCaption(ov?.billingMode, ov?.billingInterval);
          }}
        />

        <CatalogBlock
          id="section-gmat"
          eyebrow="Exam pathway"
          title="GMAT"
          subtitle="Standard · Pro · Premium — GMAT Focus Quant, Verbal & Data Insights"
          logoSrc="/brands/orbit-real/gmac.png"
          logoBg="#ffffff"
          products={gmat}
          showcaseCategory="gmat"
          billingLookup={(id) => {
            const ov = catalog.items.find((item) => item.productKey === id);
            return billingCaption(ov?.billingMode, ov?.billingInterval);
          }}
        />

        {catalog.sections.map((section) => (
          <CatalogBlock
            key={section.id}
            id={`section-${section.id}`}
            eyebrow={section.eyebrow || "Exam pathway"}
            title={section.title}
            subtitle={section.subtitle || "Packages in this section"}
            icon={GraduationCap}
            products={section.packages.map((pkg) =>
              packageToProduct(section, pkg),
            )}
            billingLookup={(productId) => {
              const pkg = section.packages.find((p) => p.id === productId);
              return pkg
                ? billingCaption(pkg.billingMode, pkg.billingInterval)
                : "one-time";
            }}
          />
        ))}

        {/* Universal Proctor Weekly Plan */}
        <Reveal>
          <section
            id="section-proctoring"
            className="mx-auto mt-14 scroll-mt-24 max-w-6xl px-4 sm:px-6"
          >
            <SectionHeading
              eyebrow="Proctoring"
              title="Every proctor app, one weekly plan"
              subtitle="One active auth key covers LockDown Browser, Honorlock, Proctorio, Examplify & 30+ suites"
              logoSrc="/hiddenmac-app-icon.png"
              logoBg="#0f172a"
            />
            <div className="comic-panel overflow-hidden bg-surface">
              <div className="grid gap-0 lg:grid-cols-12">
                <div className="flex flex-col justify-between gap-4 border-b border-border/80 bg-gradient-to-br from-primary-soft/55 via-surface to-surface p-5 sm:p-6 lg:col-span-5 lg:border-b-0 lg:border-r">
                  <div>
                    <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary">
                      Universal Access
                    </span>
                    <p className="mt-3 font-display text-3xl font-bold text-fg sm:text-4xl">
                      ${PROCTOR_WEEKLY_PRICE.toFixed(2)}
                      <span className="ml-1.5 text-sm font-semibold text-fg-muted">
                        / week
                      </span>
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-fg-muted">
                      Active while your Stripe week is paid. Cancel anytime in account settings — access continues cleanly through the end of the paid period.
                    </p>
                  </div>
                  {weekly ? (
                    <Link
                      to="/products/$slug"
                      params={{ slug: weekly.slug }}
                      className="w-full sm:w-auto"
                    >
                      <Button className="btn-comic w-full sm:w-auto" size="lg">
                        Get weekly plan
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </Link>
                  ) : null}
                </div>
                <div className="p-5 sm:p-6 lg:col-span-7">
                  <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">
                    Supported proctoring &amp; lockdown suites
                  </p>
                  <ul className="flex flex-wrap gap-1.5 sm:gap-2">
                    {PROCTOR_SOFTWARE_NAMES.map((name) => (
                      <li
                        key={name}
                        className="rounded-full border border-border bg-bg-soft/75 px-3 py-1 text-xs font-medium text-fg"
                      >
                        {name}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </section>
        </Reveal>

        {/* Research & Internships */}
        <Reveal>
          <section
            id="section-research"
            className="mx-auto mt-14 max-w-6xl scroll-mt-24 px-4 sm:px-6"
          >
            <SectionHeading
              eyebrow="Concierge services"
              title="Research papers & internships"
              subtitle="Private progress portal included after checkout — track milestones and download deliverables"
              icon={Briefcase}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Link to="/research" className="group block">
                <Card className="comic-panel card-hover h-full bg-surface/95">
                  <CardContent className="flex h-full flex-col justify-between gap-4 p-6">
                    <div className="flex gap-4">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                        <FileText className="h-6 w-6" />
                      </span>
                      <div>
                        <h3 className="font-display text-xl font-bold text-fg group-hover:text-primary">
                          Research papers
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-fg-muted">
                          Starts at $750 · Guaranteed publication platforms, custom add-ons &amp; live tracking portal.
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                      Open research quote
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </CardContent>
                </Card>
              </Link>
              <div id="section-internships" className="scroll-mt-24">
                <Link to="/internships" className="group block h-full">
                  <Card className="comic-panel card-hover h-full bg-surface/95">
                    <CardContent className="flex h-full flex-col justify-between gap-4 p-6">
                      <div className="flex gap-4">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                          <Briefcase className="h-6 w-6" />
                        </span>
                        <div>
                          <h3 className="font-display text-xl font-bold text-fg group-hover:text-primary">
                            Internships
                          </h3>
                          <p className="mt-1 text-sm leading-relaxed text-fg-muted">
                            Starts at $750 · Guaranteed $57+/hr paid roles (4–8 wks), free CV Enhancer + certs, live nearby map &amp; tracking.
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                        Open internship form
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </CardContent>
                  </Card>
                </Link>
              </div>
            </div>
          </section>
        </Reveal>

        <div className="mx-auto mt-14 max-w-6xl px-4 text-center sm:px-6">
          <p className="text-sm text-fg-muted">
            Questions before checkout? Message us on Telegram{" "}
            <a
              href={SUPPORT_TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary hover:underline"
            >
              @{SUPPORT_TELEGRAM}
            </a>
            .
          </p>
        </div>
      </div>
    </Shell>
  );
}

function SectionHeading({
  eyebrow,
  title,
  subtitle,
  icon: Icon,
  logoSrc,
  logoBg,
  moreHref,
}: {
  eyebrow?: string;
  title: string;
  subtitle: string;
  icon?: React.ComponentType<{ className?: string }>;
  logoSrc?: string;
  logoBg?: string;
  moreHref?: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-border/80 pb-3.5">
      <div className="flex items-start gap-3">
        {logoSrc ? (
          <span
            className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/80 p-1.5 shadow-sm"
            style={{ backgroundColor: logoBg || "#ffffff" }}
          >
            <img
              src={logoSrc}
              alt={title}
              className="h-full w-full object-contain"
              loading="lazy"
            />
          </span>
        ) : Icon ? (
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Icon className="h-5 w-5" />
          </span>
        ) : null}
        <div>
          {eyebrow ? (
            <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-primary">
              {eyebrow}
            </p>
          ) : null}
          <h2 className="font-display text-2xl font-bold text-fg sm:text-[1.7rem]">
            {title}
          </h2>
          <p className="mt-0.5 text-sm text-fg-muted">{subtitle}</p>
        </div>
      </div>
      {moreHref ? (
        <a
          href={moreHref}
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          View all
          <ArrowRight className="h-3.5 w-3.5" />
        </a>
      ) : null}
    </div>
  );
}

function ProductGridCard({
  product,
  billingLabel,
}: {
  product: (typeof PRODUCTS)[number];
  billingLabel?: string;
}) {
  const tier = product.tier;
  const features = product.features
    .filter((f) => !/^everything in /i.test(f))
    .slice(0, 5);

  return (
    <div
      className={cn(
        "card-hover comic-panel flex h-full flex-col justify-between overflow-hidden bg-surface",
        tier === "pro" && "border-primary/35 ring-1 ring-primary/15",
        tier === "premium" && "border-emerald-400/50 ring-1 ring-emerald-500/15",
      )}
    >
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
              {product.sectionLabel ||
                (product.category === "proctoring"
                  ? "Proctor"
                  : product.category.toUpperCase())}
            </span>
            {tier ? (
              <span
                className={cn(
                  "tier-chip",
                  tier === "standard" && "tier-chip-standard",
                  tier === "pro" && "tier-chip-pro",
                  tier === "premium" && "tier-chip-premium",
                )}
              >
                {tier}
              </span>
            ) : null}
          </div>
          {product.badge ? (
            <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 text-[10px] font-bold text-accent">
              {product.badge}
            </span>
          ) : null}
        </div>

        <h3 className="mt-2.5 font-display text-lg font-bold text-fg">
          {product.name}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-fg-muted sm:text-sm">
          {product.shortDescription}
        </p>

        {features.length ? (
          <ul className="mt-4 space-y-1.5">
            {features.map((f) => (
              <li
                key={f}
                className="flex items-start gap-2 text-xs text-fg-muted sm:text-[13px]"
              >
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border/80 bg-bg-soft/45 px-5 py-4">
        <div>
          <p className="font-display text-2xl font-bold text-fg">
            {formatUsd(product.priceUsd)}
          </p>
          <p className="text-[11px] font-medium text-muted">
            {billingLabel || "one-time"}
          </p>
        </div>
        <Link
          to="/products/$slug"
          params={{ slug: product.slug }}
          className="btn-comic inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-fg transition hover:bg-primary-hover sm:text-sm"
        >
          View details
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

function CatalogBlock({
  id,
  eyebrow,
  title,
  subtitle,
  products,
  moreHref,
  icon,
  logoSrc,
  logoBg,
  showcaseCategory,
  billingLookup,
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  subtitle: string;
  products: (typeof PRODUCTS)[number][];
  moreHref?: string;
  icon?: React.ComponentType<{ className?: string }>;
  logoSrc?: string;
  logoBg?: string;
  showcaseCategory?: string;
  billingLookup?: (productId: string) => string;
}) {
  const hasVideo = useCategoryHasShowcaseVideo(showcaseCategory);
  if (!products.length) return null;

  const gridCols =
    products.length === 1
      ? "grid-cols-1"
      : products.length === 2
        ? "grid-cols-1 md:grid-cols-2"
        : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3";

  return (
    <Reveal>
      <section
        id={id}
        className="mx-auto mt-14 scroll-mt-24 max-w-6xl px-4 sm:px-6"
      >
        <SectionHeading
          eyebrow={eyebrow}
          title={title}
          subtitle={subtitle}
          icon={icon}
          logoSrc={logoSrc}
          logoBg={logoBg}
          moreHref={moreHref}
        />
        {hasVideo && showcaseCategory ? (
          <div className="mx-auto mb-6 w-full max-w-2xl">
            <CategoryShowcaseVideo category={showcaseCategory} />
          </div>
        ) : null}
        <div className={cn("grid gap-4", gridCols)}>
          {products.map((p) => (
            <ProductGridCard
              key={p.id}
              product={p}
              billingLabel={billingLookup ? billingLookup(p.id) : undefined}
            />
          ))}
        </div>
      </section>
    </Reveal>
  );
}
