import { Link } from "@tanstack/react-router";
import { Check, Sparkles } from "lucide-react";
import { formatUsd } from "@/lib/core/payments";
import { DEFAULT_PACKAGES } from "@/lib/data/catalog";
import { useCatalog, type CatalogPackage } from "@/lib/catalog-context";
import { cn } from "@/lib/utils";

export function BuyLink({ tier, className, children }: { tier: string; className?: string; children: React.ReactNode }) {
  // Plain <a>: server route redirects to the tier's Stripe Payment Link.
  return (
    <a href={`/api/checkout/${tier}`} className={className} rel="nofollow">
      {children}
    </a>
  );
}

export function PricingCards({ packages, compact }: { packages?: CatalogPackage[]; compact?: boolean }) {
  const fromCtx = useCatalog();
  const list = packages && packages.length ? packages : fromCtx.length ? fromCtx : DEFAULT_PACKAGES.map((p) => ({ ...p, priceCents: p.price * 100 }));
  const cols = list.length;
  return (
    <div
      className={cn(
        "grid items-stretch gap-6",
        compact && "gap-4",
        cols <= 1 && "mx-auto max-w-lg",
        cols === 2 && "mx-auto max-w-4xl lg:grid-cols-2",
        cols >= 3 && "lg:grid-cols-3",
      )}
    >
      {list.map((p) => (
        <div
          key={p.slug}
          className={cn(
            "relative flex flex-col rounded-3xl border bg-surface transition-transform",
            compact ? "p-6" : "p-7",
            p.highlighted
              ? "border-primary shadow-[var(--shadow-pop)] lg:-translate-y-2 lg:scale-[1.02]"
              : "border-border shadow-[var(--shadow-card)]",
          )}
        >
          {p.highlighted ? (
            <span className="absolute -top-3.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-fg shadow">
              <Sparkles className="h-3.5 w-3.5" /> Most popular
            </span>
          ) : null}
          <h3 className="text-xl font-extrabold">{p.name}</h3>
          <p className="mt-1 text-sm text-fg-muted">{p.tagline}</p>
          <div className={cn("flex items-end gap-1.5", compact ? "mt-4" : "mt-6")}>
            <span className={cn("font-display font-extrabold tracking-tight", compact ? "text-4xl" : "text-5xl")}>{formatUsd(p.priceCents ?? p.price * 100)}</span>
            <span className="mb-1.5 text-sm text-muted">one-time</span>
          </div>
          <p className="mt-2 text-xs font-medium text-fg-muted">Best for: {p.bestFor}</p>
          <ul className="mt-6 flex-1 space-y-3">
            {p.features.map((f) => (
              <li key={f} className="flex gap-3 text-sm">
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                    p.highlighted ? "bg-primary text-primary-fg" : "bg-accent-soft text-success",
                  )}
                >
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
                <span className="text-fg">{f}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8 grid gap-2">
            <BuyLink
              tier={p.tier}
              className={cn(
                "inline-flex h-12 items-center justify-center rounded-xl text-sm font-bold transition-colors",
                p.highlighted
                  ? "bg-primary text-primary-fg hover:bg-primary-hover"
                  : "border border-border-strong text-fg hover:bg-bg-soft",
              )}
            >
              Get {p.shortName} — {formatUsd(p.priceCents ?? p.price * 100)}
            </BuyLink>
            <Link
              to="/products/$slug"
              params={{ slug: p.slug }}
              className="text-center text-xs font-semibold text-fg-muted hover:text-primary"
            >
              See what's included →
            </Link>
          </div>
        </div>
      ))}
    </div>
  );
}
