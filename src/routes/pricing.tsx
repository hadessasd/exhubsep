import { createFileRoute } from "@tanstack/react-router";
import { Check, Minus } from "lucide-react";
import { Shell } from "@/components/layout/shell";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { FaqList, SectionHeading } from "@/components/marketing/sections";
import { useCatalog } from "@/lib/catalog-context";
import { formatUsd } from "@/lib/core/payments";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing | ExamHub SAT Prep" },
      { name: "description", content: "SAT Standard $190, SAT Pro $450, SAT Premium $890. One-time price, instant access." },
    ],
  }),
  component: PricingPage,
});

const ROWS: Array<[string, string | boolean, string | boolean, string | boolean]> = [
  ["Full-length adaptive practice tests", "3", "10", "Unlimited"],
  ["Adaptive question bank (RW + Math)", true, true, true],
  ["AI tutor explanations & hints", true, true, true],
  ["Personal weekly study plan", true, true, true],
  ["Progress analytics by skill", true, true, true],
  ["Targeted drill sets for weak skills", false, true, true],
  ["Pacing & timing analytics", false, true, true],
  ["1:1 coaching sessions (45 min)", false, false, "4 sessions"],
  ["Plan built around your test date", false, false, true],
  ["Support response time", "48h", "12h", "Same day"],
];

function Cell({ v }: { v: string | boolean }) {
  if (v === true) return <Check className="mx-auto h-5 w-5 text-success" />;
  if (v === false) return <Minus className="mx-auto h-5 w-5 text-border-strong" />;
  return <span className="font-semibold text-fg">{v}</span>;
}

function PricingPage() {
  const packages = useCatalog();
  const std = packages.find((p) => p.tier === "standard");
  const pro = packages.find((p) => p.tier === "pro");
  const prem = packages.find((p) => p.tier === "premium");
  return (
    <Shell>
      <section className="hero-bg py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading
            eyebrow="Pricing"
            title="Simple, one-time pricing"
            sub="No subscriptions. Pay once and keep access for your SAT prep journey."
          />
          <div className="mt-14">
            <PricingCards />
          </div>
        </div>
      </section>

      {packages.length === 3 ? (
      <section className="py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <h2 className="text-center text-2xl font-extrabold">Compare packages</h2>
          <div className="mt-8 overflow-x-auto rounded-2xl border border-border bg-surface">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-2 text-left">
                  <th className="px-5 py-4 font-semibold text-fg-muted">Feature</th>
                  <th className="px-5 py-4 text-center font-bold">Standard<div className="text-xs font-medium text-muted">{formatUsd(std?.priceCents ?? 19000)}</div></th>
                  <th className="bg-primary-soft px-5 py-4 text-center font-bold text-primary">Pro<div className="text-xs font-medium">{formatUsd(pro?.priceCents ?? 45000)}</div></th>
                  <th className="px-5 py-4 text-center font-bold">Premium<div className="text-xs font-medium text-muted">{formatUsd(prem?.priceCents ?? 89000)}</div></th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map(([label, a, b, c]) => (
                  <tr key={label} className="border-b border-border last:border-0">
                    <td className="px-5 py-3.5 text-fg">{label}</td>
                    <td className="px-5 py-3.5 text-center"><Cell v={a} /></td>
                    <td className="bg-primary-soft/40 px-5 py-3.5 text-center"><Cell v={b} /></td>
                    <td className="px-5 py-3.5 text-center"><Cell v={c} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
      ) : null}

      <section className="py-8">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionHeading eyebrow="FAQ" title="Before you buy" />
          <div className="mt-10">
            <FaqList />
          </div>
        </div>
      </section>
    </Shell>
  );
}
