import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  Film,
  History,
  Loader2,
  Lock,
  MessageSquare,
  Package,
  ShoppingBag,
  Tag,
  KeyRound,
} from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { OrdersPanel } from "@/components/admin/orders-panel";
import { DeliveryPanel } from "@/components/admin/delivery-panel";
import { ShowcasePanel } from "@/components/admin/showcase-panel";
import { ReviewsPanel } from "@/components/admin/reviews-panel";
import { AuditPanel } from "@/components/admin/audit-panel";
import { PackagesPanel } from "@/components/admin/packages-panel";
import { AccessCodesPanel } from "@/components/admin/access-codes-panel";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { adminOverview } from "@/lib/server/fns";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin | ExamHub" }, { name: "robots", content: "noindex" }] }),
  component: AdminPage,
});

type Overview = Awaited<ReturnType<typeof adminOverview>>;
const TABS = [
  { id: "overview", label: "Overview", icon: DollarSign },
  { id: "packages", label: "Packages", icon: Tag },
  { id: "orders", label: "Orders", icon: ShoppingBag },
  { id: "delivery", label: "Delivery", icon: Package },
  { id: "codes", label: "Access codes", icon: KeyRound },
  { id: "video", label: "Homepage videos", icon: Film },
  { id: "reviews", label: "Reviews", icon: MessageSquare },
  { id: "audit", label: "Audit log", icon: History },
] as const;
type TabId = (typeof TABS)[number]["id"];

function AdminPage() {
  const { user, isPending } = useCurrentUserState();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [denied, setDenied] = useState(false);
  const [tab, setTab] = useState<TabId>("overview");
  const userId = user?.id ?? null;

  useEffect(() => {
    if (isPending || !userId) return;
    adminOverview()
      .then(setOverview)
      .catch(() => setDenied(true));
  }, [userId, isPending]);

  if (!isPending && (!user || denied)) {
    return (
      <div className="hero-bg flex min-h-dvh items-center justify-center px-4">
        <div className="max-w-sm rounded-3xl border border-border bg-surface p-8 text-center">
          <Lock className="mx-auto h-8 w-8 text-muted" />
          <h1 className="mt-3 text-xl font-bold">Admin only</h1>
          <p className="mt-2 text-sm text-fg-muted">Sign in with the admin account to continue.</p>
          <Button asChild className="mt-5">
            <Link to="/login" search={{ redirect: "/admin", mode: "signin" }}>Sign in</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted" />
      </div>
    );
  }

  const s = overview.stats;
  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Logo />
          <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-bold text-primary">Admin</span>
          <div className="ml-auto flex items-center gap-2 text-sm text-fg-muted">
            <span className="hidden sm:inline">{user?.primaryEmail}</span>
            <Button asChild variant="secondary" size="sm">
              <Link to="/">View site</Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <nav className="mb-8 flex gap-1 overflow-x-auto rounded-2xl border border-border bg-surface p-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors",
                tab === t.id ? "bg-primary text-primary-fg" : "text-fg-muted hover:bg-bg-soft hover:text-fg",
              )}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
              {t.id === "orders" && s.needsReview ? (
                <span className="rounded-full bg-warning px-1.5 text-[10px] text-white">{s.needsReview}</span>
              ) : null}
              {t.id === "reviews" && s.pendingReviews ? (
                <span className="rounded-full bg-warning px-1.5 text-[10px] text-white">{s.pendingReviews}</span>
              ) : null}
            </button>
          ))}
        </nav>

        {tab === "overview" ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Revenue (Stripe, paid)" value={`$${(s.revenueCents / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`} />
              <Stat label="Active orders" value={String(s.paid)} />
              <Stat label="Need review" value={String(s.needsReview)} warn={s.needsReview > 0} />
              <Stat label="Payment processing" value={String(s.pending)} />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {(["standard", "pro", "premium"] as const).map((t) => (
                <div key={t} className="rounded-2xl border border-border bg-surface p-5">
                  <p className="text-sm font-semibold capitalize text-fg-muted">SAT {t}</p>
                  <p className="mt-1 font-display text-3xl font-extrabold">{s.byTier[t]}</p>
                  <p className="text-xs text-muted">active buyers</p>
                </div>
              ))}
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5">
              <h3 className="font-bold">System checks</h3>
              <ul className="mt-3 space-y-2 text-sm">
                <Check ok={overview.stripeWebhookConfigured} label="Stripe webhook signing secret (STRIPE_WEBHOOK_SECRET)" hint="Without it, webhooks are rejected and orders rely on the success-page check." />
                <Check ok={overview.stripeApiConfigured} label="Stripe API key (STRIPE_SECRET_KEY)" hint="Used to confirm payments on the success page." />
                <Check ok={overview.persistentDb} label="Persistent database (DATABASE_URL)" hint="Without it, orders, files and the showcase video are lost on restart." />
              </ul>
            </div>
          </div>
        ) : tab === "packages" ? (
          <PackagesPanel />
        ) : tab === "orders" ? (
          <OrdersPanel />
        ) : tab === "delivery" ? (
          <DeliveryPanel />
        ) : tab === "codes" ? (
          <AccessCodesPanel />
        ) : tab === "video" ? (
          <ShowcasePanel persistentDb={overview.persistentDb} />
        ) : tab === "reviews" ? (
          <ReviewsPanel />
        ) : (
          <AuditPanel />
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={cn("rounded-2xl border bg-surface p-5", warn ? "border-warning" : "border-border")}>
      <p className="text-sm font-medium text-fg-muted">{label}</p>
      <p className="mt-1 font-display text-3xl font-extrabold">{value}</p>
    </div>
  );
}

function Check({ ok, label, hint }: { ok: boolean; label: string; hint: string }) {
  return (
    <li className="flex gap-2">
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />}
      <span>
        <span className="font-medium">{label}</span>
        {!ok ? <span className="block text-xs text-fg-muted">{hint}</span> : null}
      </span>
    </li>
  );
}
