import { Link } from "@tanstack/react-router";
import { SUPPORT_EMAIL } from "@/lib/data/catalog";
import { useCatalog } from "@/lib/catalog-context";
import { formatUsd } from "@/lib/core/payments";
import { Logo } from "./logo";

export function SiteFooter() {
  const packages = useCatalog();
  return (
    <footer className="mt-24 border-t border-border bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo />
          <p className="mt-4 max-w-sm text-sm text-fg-muted">
            Adaptive SAT practice, AI tutor explanations and study plans that adjust to you. Built to help
            students prepare with confidence.
          </p>
        </div>
        <div>
          <h4 className="text-sm font-bold text-fg">Packages</h4>
          <ul className="mt-3 space-y-2 text-sm text-fg-muted">
            {packages.map((p) => (
              <li key={p.slug}>
                <Link to="/products/$slug" params={{ slug: p.slug }} className="hover:text-fg">
                  {p.name} · {formatUsd(p.priceCents ?? p.price * 100)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-bold text-fg">Company</h4>
          <ul className="mt-3 space-y-2 text-sm text-fg-muted">
            <li>
              <a href="/#faq" className="hover:text-fg">FAQ</a>
            </li>
            <li>
              <Link to="/orders" className="hover:text-fg">Student dashboard</Link>
            </li>
            <li>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-fg">{SUPPORT_EMAIL}</a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} ExamHub. All rights reserved.</p>
          <p>SAT® is a trademark registered by the College Board, which is not affiliated with, and does not endorse, ExamHub.</p>
        </div>
      </div>
    </footer>
  );
}
