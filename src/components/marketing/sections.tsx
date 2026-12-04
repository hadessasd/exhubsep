import { useState } from "react";
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  Sparkles,
  Star,
  Target,
  Users,
} from "lucide-react";
import { FAQ, FEATURES, STEPS } from "@/lib/data/catalog";
import { cn } from "@/lib/utils";

const ICONS = {
  target: Target,
  clipboard: ClipboardCheck,
  sparkles: Sparkles,
  calendar: CalendarDays,
  chart: BarChart3,
  users: Users,
} as const;

export function SectionHeading({
  eyebrow,
  title,
  sub,
  center = true,
}: {
  eyebrow: string;
  title: React.ReactNode;
  sub?: string;
  center?: boolean;
}) {
  return (
    <div className={cn("max-w-2xl", center && "mx-auto text-center")}>
      <p className="text-sm font-bold uppercase tracking-widest text-primary">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">{title}</h2>
      {sub ? <p className="mt-4 text-base text-fg-muted sm:text-lg">{sub}</p> : null}
    </div>
  );
}

export function FeaturesGrid() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {FEATURES.map((f) => {
        const Icon = ICONS[f.icon];
        return (
          <div
            key={f.title}
            className="group rounded-2xl border border-border bg-surface p-6 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-primary/40"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-soft text-primary transition-colors group-hover:bg-primary group-hover:text-primary-fg">
              <Icon className="h-5 w-5" />
            </div>
            <h3 className="mt-5 text-lg font-bold">{f.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-fg-muted">{f.body}</p>
          </div>
        );
      })}
    </div>
  );
}

export function HowItWorks() {
  return (
    <ol className="grid gap-5 md:grid-cols-4">
      {STEPS.map((s, i) => (
        <li key={s.title} className="relative rounded-2xl border border-border bg-surface p-6">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent font-display text-base font-extrabold text-white">
            {i + 1}
          </span>
          <h3 className="mt-4 text-base font-bold">{s.title}</h3>
          <p className="mt-2 text-sm text-fg-muted">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}

export function FaqList() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="mx-auto max-w-3xl divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
      {FAQ.map((f, i) => (
        <div key={f.q}>
          <button
            className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
            onClick={() => setOpen(open === i ? null : i)}
            aria-expanded={open === i}
          >
            <span className="font-semibold text-fg">{f.q}</span>
            <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted transition-transform", open === i && "rotate-180")} />
          </button>
          {open === i ? <p className="px-6 pb-5 text-sm leading-relaxed text-fg-muted">{f.a}</p> : null}
        </div>
      ))}
    </div>
  );
}

export type PublicReview = {
  id: string;
  tier: string;
  rating: number;
  displayName: string;
  body: string;
  createdAt: string;
};

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex gap-0.5", className)} aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn("h-4 w-4", n <= Math.round(value) ? "fill-warning text-warning" : "text-border-strong")} />
      ))}
    </span>
  );
}

/** Only approved reviews from verified buyers — empty state when there are none. */
export function ReviewsSection({
  data,
}: {
  data: { reviews: PublicReview[]; count: number; average: number | null } | null;
}) {
  if (!data || data.count === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-border-strong bg-surface p-8 text-center">
        <p className="font-semibold text-fg">Verified student reviews will appear here.</p>
        <p className="mt-2 text-sm text-fg-muted">
          Only students with a paid package can review ExamHub, and every review is shown as written.
        </p>
      </div>
    );
  }
  return (
    <div>
      <div className="mb-8 flex items-center justify-center gap-3 text-sm text-fg-muted">
        <Stars value={data.average ?? 0} />
        <span>
          <strong className="text-fg">{data.average?.toFixed(1)}</strong> from {data.count} verified{" "}
          {data.count === 1 ? "student" : "students"}
        </span>
      </div>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {data.reviews.map((r) => (
          <figure key={r.id} className="rounded-2xl border border-border bg-surface p-6">
            <Stars value={r.rating} />
            <blockquote className="mt-3 text-sm leading-relaxed text-fg">“{r.body}”</blockquote>
            <figcaption className="mt-4 text-xs text-fg-muted">
              <span className="font-semibold text-fg">{r.displayName}</span> · SAT {r.tier[0]!.toUpperCase() + r.tier.slice(1)} · Verified purchase
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
