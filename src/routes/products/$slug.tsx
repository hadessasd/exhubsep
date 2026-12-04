import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, Check, CreditCard, LayoutDashboard, Mail, ShieldCheck } from "lucide-react";
import { Shell } from "@/components/layout/shell";
import { BuyLink } from "@/components/marketing/pricing-cards";
import { formatUsd } from "@/lib/core/payments";
import { getPublicCatalog } from "@/lib/server/fns";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/products/$slug")({
  loader: async ({ params }) => {
    const packages = await getPublicCatalog();
    const pkg = packages.find((p) => p.slug === params.slug);
    if (!pkg) throw notFound();
    return { pkg, packages };
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.pkg.name} — ${formatUsd(loaderData.pkg.priceCents)} | ExamHub` },
          { name: "description", content: loaderData.pkg.description },
        ]
      : [{ title: "Package | ExamHub" }],
  }),
  notFoundComponent: () => (
    <Shell>
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold">Package not found</h1>
        <Link to="/pricing" className="mt-4 inline-block text-primary">See all packages →</Link>
      </div>
    </Shell>
  ),
  component: ProductPage,
});

function ProductPage() {
  const { pkg, packages } = Route.useLoaderData();
  const others = packages.filter((p) => p.slug !== pkg.slug);
  return (
    <Shell>
      <section className="hero-bg">
        <div className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6">
          <Link to="/pricing" className="inline-flex items-center gap-1 text-sm font-medium text-fg-muted hover:text-fg">
            <ArrowLeft className="h-4 w-4" /> All packages
          </Link>
          <div className="mt-8 grid gap-10 lg:grid-cols-[1.4fr_1fr]">
            <div>
              {pkg.highlighted ? (
                <span className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-fg">Most popular</span>
              ) : null}
              <h1 className="mt-4 text-4xl font-extrabold sm:text-5xl">{pkg.name}</h1>
              <p className="mt-3 text-lg text-fg-muted">{pkg.tagline}</p>
              <p className="mt-6 max-w-2xl leading-relaxed text-fg">{pkg.description}</p>

              <h2 className="mt-10 text-xl font-bold">What's included</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {pkg.features.map((f) => (
                  <li key={f} className="flex gap-3 rounded-xl border border-border bg-surface p-4 text-sm">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-success">
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                    {f}
                  </li>
                ))}
              </ul>

              <h2 className="mt-10 text-xl font-bold">After you buy</h2>
              <ol className="mt-4 space-y-3">
                {[
                  { icon: CreditCard, t: "Check out securely with Stripe." },
                  { icon: Mail, t: "Sign in (or create an account) with the same email you used at checkout." },
                  { icon: LayoutDashboard, t: `Your ${pkg.shortName} materials, setup steps and resources unlock on your dashboard.` },
                ].map(({ icon: Icon, t }, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm text-fg">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                      <Icon className="h-4 w-4" />
                    </span>
                    {t}
                  </li>
                ))}
              </ol>
            </div>

            <aside className="lg:sticky lg:top-24 lg:self-start">
              <div className={cn("rounded-3xl border bg-surface p-7", pkg.highlighted ? "border-primary shadow-[var(--shadow-pop)]" : "border-border shadow-[var(--shadow-card)]")}>
                <p className="text-sm font-semibold text-fg-muted">{pkg.name}</p>
                <div className="mt-2 flex items-end gap-1.5">
                  <span className="font-display text-5xl font-extrabold">{formatUsd(pkg.priceCents)}</span>
                  <span className="mb-1.5 text-sm text-muted">one-time</span>
                </div>
                <p className="mt-2 text-xs text-fg-muted">Best for: {pkg.bestFor}</p>
                <BuyLink
                  tier={pkg.tier}
                  className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-fg transition-colors hover:bg-primary-hover"
                >
                  Buy {pkg.shortName} — {formatUsd(pkg.priceCents)}
                </BuyLink>
                <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted">
                  <ShieldCheck className="h-4 w-4" /> Secure checkout by Stripe · 7-day refund
                </p>
              </div>
              <div className="mt-6 grid gap-3">
                {others.map((o) => (
                  <Link
                    key={o.slug}
                    to="/products/$slug"
                    params={{ slug: o.slug }}
                    className="flex items-center justify-between rounded-2xl border border-border bg-surface px-5 py-4 text-sm hover:border-primary/40"
                  >
                    <span className="font-semibold">{o.name}</span>
                    <span className="text-fg-muted">{formatUsd(o.priceCents)} →</span>
                  </Link>
                ))}
              </div>
            </aside>
          </div>
        </div>
      </section>
    </Shell>
  );
}
