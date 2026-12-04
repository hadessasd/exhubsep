import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, LineChart, ShieldCheck, Sparkles, Timer } from "lucide-react";
import { Shell } from "@/components/layout/shell";
import { Button } from "@/components/ui/button";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { ShowcaseVideo } from "@/components/marketing/showcase-video";
import { DEFAULT_SLOT_EYEBROW, DEFAULT_SLOT_HEADING } from "@/lib/core/showcase-slot";
import {
  FaqList,
  FeaturesGrid,
  HowItWorks,
  ReviewsSection,
  SectionHeading,
} from "@/components/marketing/sections";
import { getHomeData } from "@/lib/server/fns";

export const Route = createFileRoute("/")({
  loader: async () => {
    try {
      return await getHomeData();
    } catch {
      return { videos: { top: null, bottom: null }, showcase: null, reviews: null, packages: null };
    }
  },
  head: () => ({
    meta: [
      { title: "ExamHub | Adaptive SAT Prep, Practice Tests & AI Tutor" },
      {
        name: "description",
        content:
          "Prepare for the digital SAT with adaptive practice, full-length practice tests, AI tutor explanations and a study plan that adapts to you.",
      },
    ],
  }),
  component: HomePage,
});

function HeroMock() {
  return (
    <div className="relative sm:mb-20" data-hero-mock="">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-primary/20 via-transparent to-accent/20 blur-2xl" />
      <div className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-pop)]">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Math · Module 2</p>
            <p className="font-display text-base font-bold">Question 14 of 22</p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-bg-soft px-2.5 py-1 text-xs font-semibold text-fg-muted">
            <Timer className="h-3.5 w-3.5" /> 18:42
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-bg-soft">
          <div className="h-full w-[64%] rounded-full bg-gradient-to-r from-primary to-accent" />
        </div>
        <p className="mt-5 text-sm leading-relaxed text-fg">
          If 3x + 7 = 2x − 5, what is the value of x + 12?
        </p>
        <div className="mt-4 grid gap-2">
          {["−12", "0", "12", "24"].map((a, i) => (
            <div
              key={a}
              className={
                i === 1
                  ? "flex items-center justify-between rounded-xl border-2 border-success bg-success-soft px-4 py-2.5 text-sm font-semibold text-success"
                  : "rounded-xl border border-border px-4 py-2.5 text-sm text-fg-muted"
              }
            >
              <span>
                {String.fromCharCode(65 + i)}. {a}
              </span>
              {i === 1 ? <CheckCircle2 className="h-4 w-4" /> : null}
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-2xl bg-primary-soft p-4 sm:ml-0">
          <p className="flex items-center gap-1.5 text-xs font-bold text-primary">
            <Sparkles className="h-3.5 w-3.5" /> AI tutor
          </p>
          <p className="mt-1 text-xs leading-relaxed text-fg">
            Subtract 2x from both sides → x + 7 = −5, so x = −12. Then x + 12 = 0.
          </p>
        </div>
      </div>
      <div className="absolute -bottom-24 -left-8 hidden w-44 rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-card)] sm:block">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-fg-muted">
          <LineChart className="h-3.5 w-3.5 text-accent" /> Weekly progress
        </p>
        <div className="mt-3 flex h-14 items-end gap-1.5">
          {[38, 46, 44, 58, 63, 71, 80].map((h, i) => (
            <div key={i} className="flex-1 rounded-t bg-gradient-to-t from-primary/60 to-accent" style={{ height: `${h}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}

function HomePage() {
  const data = Route.useLoaderData();
  const packages = data.packages ?? undefined;
  return (
    <Shell>
      {/* Pricing first — above the fold */}
      <section id="pricing" className="hero-bg relative scroll-mt-20 overflow-hidden">
        <div className="grid-fade pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-8 sm:px-6 sm:pt-10">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-primary">Pricing</p>
          <h1 className="mt-2 text-center text-3xl font-extrabold tracking-tight sm:text-4xl">
            Choose your SAT prep package
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-center text-sm text-fg-muted">
            One-time price. Instant access after checkout.
          </p>
          <div className="mt-8">
            <PricingCards packages={packages ?? undefined} compact />
          </div>
          <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-muted">
            <ShieldCheck className="h-4 w-4" /> Secure checkout by Stripe · No score guarantees, just a plan that works if you do
          </p>
        </div>
      </section>

      {/* Top video — second section */}
      <section id="demo" className="scroll-mt-20 py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <SectionHeading
            eyebrow={DEFAULT_SLOT_EYEBROW.top}
            title={data.videos?.top?.heading || data.showcase?.heading || DEFAULT_SLOT_HEADING.top}
            sub="A real session in the ExamHub prep app: adaptive questions, instant AI explanations and your progress updating as you go."
          />
          <div className="mt-12">
            <ShowcaseVideo data={data.videos?.top ?? data.showcase ?? null} />
          </div>
        </div>
      </section>

      {/* Hero */}
      <section className="relative overflow-hidden bg-surface-2">
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-fg-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Built for the digital SAT
            </span>
            <h2 className="mt-6 text-4xl font-extrabold sm:text-5xl">
              Study smarter for the SAT with <span className="text-gradient">practice that adapts to you</span>
            </h2>
            <p className="mt-6 max-w-xl text-lg text-fg-muted">
              Adaptive practice, full-length practice tests, step-by-step AI explanations and a study plan that
              updates as you improve, all in one place.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <a href="#pricing">
                  See packages <ArrowRight />
                </a>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <a href="#demo">Watch it in action</a>
              </Button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-fg-muted">
              {["One-time payment", "Instant access after checkout", "7-day refund"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-accent" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <HeroMock />
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20 bg-surface-2 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow="Features"
            title="Everything you need to prepare, nothing you don't"
            sub="Each part of ExamHub is designed around how the digital SAT actually works."
          />
          <div className="mt-12">
            <FeaturesGrid />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow="How it works" title="From checkout to your first study session in minutes" />
          <div className="mt-12">
            <HowItWorks />
          </div>
        </div>
      </section>

      {/* Reviews */}
      <section id="reviews" className="scroll-mt-20 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow="Reviews" title="What verified students say" />
          <div className="mt-10">
            <ReviewsSection data={data.reviews} />
          </div>
        </div>
      </section>


      {/* Bottom video */}
      <section id="video-bottom" className="scroll-mt-20 bg-surface-2 py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <SectionHeading
            eyebrow={DEFAULT_SLOT_EYEBROW.bottom}
            title={data.videos?.bottom?.heading || DEFAULT_SLOT_HEADING.bottom}
            sub="Another look at how ExamHub works — added by the admin, just like the video above."
          />
          <div className="mt-12">
            <ShowcaseVideo data={data.videos?.bottom ?? null} />
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow="FAQ" title="Questions, answered" />
          <div className="mt-10">
            <FaqList />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pt-12 sm:px-6">
        <div className="mx-auto max-w-5xl overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-[#2a8f73] p-10 text-center text-white sm:p-14">
          <h2 className="text-3xl font-extrabold sm:text-4xl">Ready to start preparing?</h2>
          <p className="mx-auto mt-4 max-w-xl text-white/80">
            Choose a package and get access to your dashboard right after checkout.
          </p>
          <a
            href="#pricing"
            className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-sm font-bold text-[#1e1b4b] transition-transform hover:scale-[1.02]"
          >
            See packages <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </section>
    </Shell>
  );
}
