import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/layout/shell";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatUsd } from "@/lib/utils";
import { toast } from "sonner";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Printer,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";

type DeliveryItem = {
  label: string;
  fileUrl: string | null;
  message: string | null;
  steps: string | null;
  instructions: string | null;
  fileName: string | null;
  os: string | null;
};

type SubRow = {
  subscriptionId: string;
  sessionId: string;
  productKey: string;
  productLabel: string | null;
  amountCents: number;
  currency: string;
  billingInterval: string;
  subscriptionStatus: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  machineStatus: string | null;
  expiresAt: string | null;
  authCode: string | null;
  whitelistCategory: string | null;
  saleId: string | null;
  invoiceNumber: string | null;
  delivery: DeliveryItem[];
  driveUrl: string | null;
};

type PurchaseRow = {
  sessionId: string;
  productKey: string;
  productLabel: string | null;
  amountCents: number;
  currency: string;
  createdAt: string | null;
  isRecurring: boolean;
  subscriptionId: string | null;
  subscriptionStatus: string | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  billingInterval: string | null;
  authCode: string | null;
  machineStatus: string | null;
  expiresAt: string | null;
  saleId: string | null;
  invoiceNumber: string | null;
  trackingToken: string | null;
  delivery: DeliveryItem[];
  driveUrl: string | null;
};

export const Route = createFileRoute("/account")({
  component: AccountPage,
  head: () => ({ meta: [{ title: "Account & Subscriptions | ExamHub" }] }),
});

function intervalLabel(interval: string | null | undefined): string {
  if (interval === "year") return "year";
  if (interval === "month") return "month";
  return "week";
}

function AccountPage() {
  const { isAdmin } = Route.useRouteContext();
  const { user, isPending } = useCurrentUserState();
  const [subs, setSubs] = useState<SubRow[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/account/subscription", {
        credentials: "include",
      });
      const data = (await res.json()) as {
        subscriptions?: SubRow[];
        purchases?: PurchaseRow[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not load account data");
        return;
      }
      setSubs(data.subscriptions || []);
      setPurchases(data.purchases || []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load account data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void load();
  }, [user, load]);

  async function runSubAction(
    subscriptionId: string,
    action: "cancel" | "cancel_now" | "resume",
  ) {
    if (action === "cancel_now") {
      if (
        !confirm(
          "Cancel this subscription immediately? Your auth code will expire right away and will stop working in HiddenMac.",
        )
      ) {
        return;
      }
    }
    setBusyKey(`${subscriptionId}:${action}`);
    setNote("");
    setError("");
    try {
      const res = await fetch("/api/account/subscription", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscriptionId, action }),
      });
      const data = (await res.json()) as {
        error?: string;
        expiresAt?: string | null;
        status?: string;
      };
      if (!res.ok) {
        const msg = data.error || "Could not update subscription";
        setError(msg);
        toast.error(msg);
        return;
      }
      if (action === "resume") {
        const msg = "Subscription resumed — auto-renewal is back on.";
        setNote(msg);
        toast.success(msg);
      } else if (action === "cancel_now") {
        const msg = "Subscription canceled immediately and auth code expired.";
        setNote(msg);
        toast.success(msg);
      } else {
        const msg = data.expiresAt
          ? `Renewal is off. Your auth code stays active until ${new Date(data.expiresAt).toLocaleString()}, then expires automatically.`
          : "Renewal is off. Your auth code stays active until your paid period ends.";
        setNote(msg);
        toast.success("Subscription scheduled to cancel at period end");
      }
      await load();
    } finally {
      setBusyKey(null);
    }
  }

  async function openBillingPortal() {
    setBusyKey("portal");
    try {
      const res = await fetch("/api/account/subscription", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "portal" }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Stripe billing portal unavailable");
      }
      window.location.href = data.url;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not open Stripe portal",
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function copy(text: string, label = "Copied") {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label);
    } catch {
      toast.error("Copy failed");
    }
  }

  const oneTimePurchases = purchases.filter((p) => !p.subscriptionId);

  return (
    <Shell isAdmin={isAdmin}>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
              Account &amp; Billing
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold text-fg">
              Subscriptions &amp; Downloads
            </h1>
          </div>
          {user ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loading}
                onClick={() => void load()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
              {subs.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyKey === "portal"}
                  onClick={() => void openBillingPortal()}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Stripe Billing Portal
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        <p className="mt-2 text-sm leading-relaxed text-fg-muted">
          Manage your recurring ExamHub subscriptions, copy your whitelisted auth
          codes, and download HiddenMac directly from Google Drive. Cancel any
          subscription below — access stays active until the end of your paid
          period (or cancel immediately), and expires automatically if a renewal
          is not paid.
        </p>

        {isPending ? (
          <p className="mt-6 text-sm text-fg-muted">Loading…</p>
        ) : null}
        {!isPending && !user ? <RedirectToSignIn /> : null}

        {user ? (
          <div className="mt-6 space-y-6">
            <p className="text-sm text-fg">
              Signed in as{" "}
              <strong>{user.primaryEmail || user.displayName}</strong>
            </p>
            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            ) : null}
            {note ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                {note}
              </div>
            ) : null}

            {/* Recurring Subscriptions */}
            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold text-fg">
                Recurring Subscriptions
              </h2>
              {loading ? (
                <div className="h-28 animate-pulse rounded-2xl bg-bg-soft" />
              ) : subs.length === 0 ? (
                <Card>
                  <CardContent className="p-5 text-sm text-fg-muted">
                    No recurring subscriptions found on this account yet. Paid
                    with a Stripe session? Open{" "}
                    <Link
                      to="/activate"
                      search={{ session_id: undefined }}
                      className="font-semibold text-primary hover:underline"
                    >
                      /activate
                    </Link>{" "}
                    or check{" "}
                    <Link
                      to="/orders"
                      className="font-semibold text-primary hover:underline"
                    >
                      My Dashboard
                    </Link>
                    .
                  </CardContent>
                </Card>
              ) : (
                subs.map((row) => {
                  const ends = row.currentPeriodEnd
                    ? new Date(row.currentPeriodEnd)
                    : row.expiresAt
                      ? new Date(row.expiresAt)
                      : null;
                  const ended =
                    row.subscriptionStatus === "canceled" ||
                    row.subscriptionStatus === "incomplete_expired" ||
                    row.machineStatus === "expired" ||
                    row.machineStatus === "blocked" ||
                    (ends !== null && ends.getTime() <= Date.now());
                  const live = !ended && (row.machineStatus === "active" || row.subscriptionStatus === "active" || row.subscriptionStatus === "trialing");
                  const interval = intervalLabel(row.billingInterval);
                  const primaryDelivery = row.delivery[0];
                  const driveHref =
                    primaryDelivery?.fileUrl || row.driveUrl || null;

                  return (
                    <Card key={row.subscriptionId}>
                      <CardContent className="space-y-4 p-5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-display text-lg font-bold text-fg">
                              {row.productLabel || row.productKey}
                            </p>
                            <p className="text-sm text-fg-muted">
                              {formatUsd(row.amountCents / 100)} / {interval}
                              {row.whitelistCategory
                                ? ` · scope: ${row.whitelistCategory.toUpperCase()}`
                                : ""}
                            </p>
                          </div>
                          {ended ? (
                            <Badge variant="danger">
                              <XCircle className="mr-1 h-3.5 w-3.5" />
                              {row.subscriptionStatus === "past_due"
                                ? "Payment failed"
                                : "Canceled / Expired"}
                            </Badge>
                          ) : row.cancelAtPeriodEnd ? (
                            <Badge variant="warning">
                              Canceling at period end
                            </Badge>
                          ) : (
                            <Badge variant="success">
                              <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                              Active · Auto-renews
                            </Badge>
                          )}
                        </div>

                        <p className="text-xs text-fg-muted">
                          Whitelist status:{" "}
                          <strong className="text-fg">
                            {live ? "Active" : row.machineStatus || row.subscriptionStatus}
                          </strong>
                          {ends
                            ? row.cancelAtPeriodEnd
                              ? ` · Access ends ${ends.toLocaleString()} (no further charges)`
                              : ended
                                ? ` · Ended ${ends.toLocaleString()}`
                                : ` · Next renewal ${ends.toLocaleString()}`
                            : ""}
                        </p>

                        {row.authCode ? (
                          <div className="space-y-2 rounded-xl border border-border bg-bg-soft/70 p-3">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                              Whitelisted Auth Code
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <code className="break-all rounded-lg bg-surface px-2.5 py-1.5 font-mono text-xs text-fg">
                                {row.authCode}
                              </code>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void copy(row.authCode!, "Auth code copied")
                                }
                              >
                                <Copy className="h-3.5 w-3.5" />
                                Copy
                              </Button>
                            </div>
                          </div>
                        ) : null}

                        {driveHref && !ended ? (
                          <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                            <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-900">
                              Product Download (Google Drive)
                            </p>
                            <div className="flex flex-wrap items-center gap-2">
                              <a
                                href={driveHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-fg hover:opacity-90"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Download {primaryDelivery?.fileName || "HiddenMac.zip"}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void copy(driveHref, "Google Drive link copied")
                                }
                              >
                                <Copy className="h-3.5 w-3.5" />
                                Copy Drive link
                              </Button>
                            </div>
                            {primaryDelivery?.steps ? (
                              <details className="pt-1 text-xs">
                                <summary className="cursor-pointer font-semibold text-primary">
                                  macOS setup instructions &amp; Terminal command
                                </summary>
                                {primaryDelivery.instructions ? (
                                  <p className="mt-2 whitespace-pre-wrap text-fg">
                                    {primaryDelivery.instructions}
                                  </p>
                                ) : null}
                                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-surface p-2 font-mono text-[11px] text-fg">
                                  {primaryDelivery.steps}
                                </pre>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="mt-1.5 h-7 text-xs"
                                  onClick={() =>
                                    void copy(
                                      primaryDelivery.steps!,
                                      "Terminal command copied",
                                    )
                                  }
                                >
                                  <Copy className="h-3 w-3" />
                                  Copy command
                                </Button>
                              </details>
                            ) : null}
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {!ended && !row.cancelAtPeriodEnd ? (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void runSubAction(row.subscriptionId, "cancel")
                                }
                              >
                                {busyKey === `${row.subscriptionId}:cancel`
                                  ? "Canceling…"
                                  : `Cancel at end of ${interval}`}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void runSubAction(
                                    row.subscriptionId,
                                    "cancel_now",
                                  )
                                }
                              >
                                {busyKey === `${row.subscriptionId}:cancel_now`
                                  ? "Canceling…"
                                  : "Cancel immediately"}
                              </Button>
                            </>
                          ) : null}

                          {!ended && row.cancelAtPeriodEnd ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void runSubAction(row.subscriptionId, "resume")
                                }
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                {busyKey === `${row.subscriptionId}:resume`
                                  ? "Resuming…"
                                  : "Resume subscription"}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void runSubAction(
                                    row.subscriptionId,
                                    "cancel_now",
                                  )
                                }
                              >
                                Cancel immediately
                              </Button>
                            </>
                          ) : null}

                          {row.saleId ? (
                            <a
                              href={`/api/payment-links/invoice?sale=${encodeURIComponent(row.saleId)}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <Button type="button" size="sm" variant="ghost">
                                <Printer className="h-3.5 w-3.5" />
                                Receipt
                              </Button>
                            </a>
                          ) : null}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </section>

            {/* One-Time Verified Stripe Purchases */}
            {oneTimePurchases.length > 0 ? (
              <section className="space-y-3">
                <h2 className="font-display text-xl font-bold text-fg">
                  One-Time Purchases &amp; Downloads
                </h2>
                {oneTimePurchases.map((p) => {
                  const primaryDelivery = p.delivery[0];
                  const driveHref =
                    primaryDelivery?.fileUrl || p.driveUrl || null;
                  return (
                    <Card key={p.sessionId}>
                      <CardContent className="space-y-3 p-5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-display text-base font-bold text-fg">
                              {p.productLabel || p.productKey}
                            </p>
                            <p className="text-xs text-fg-muted">
                              {formatUsd(p.amountCents / 100)} · One-time
                              {p.createdAt
                                ? ` · ${new Date(p.createdAt).toLocaleDateString()}`
                                : ""}
                            </p>
                          </div>
                          <Badge variant="success">Paid</Badge>
                        </div>

                        {p.authCode ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="break-all rounded-lg bg-bg-soft px-2.5 py-1.5 font-mono text-xs text-fg">
                              {p.authCode}
                            </code>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                void copy(p.authCode!, "Auth code copied")
                              }
                            >
                              <Copy className="h-3.5 w-3.5" />
                              Copy code
                            </Button>
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-2">
                          {driveHref ? (
                            <a
                              href={driveHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-fg hover:opacity-90"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download {primaryDelivery?.fileName || "HiddenMac.zip"}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                          {p.trackingToken ? (
                            <Link
                              to="/progress/$token"
                              params={{ token: p.trackingToken }}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-fg hover:opacity-90"
                            >
                              Open Live Tracking →
                            </Link>
                          ) : null}
                          <Link
                            to="/activate"
                            search={{ session_id: p.sessionId }}
                          >
                            <Button type="button" size="sm" variant="outline">
                              Open /activate
                            </Button>
                          </Link>
                          {p.saleId ? (
                            <a
                              href={`/api/payment-links/invoice?sale=${encodeURIComponent(p.saleId)}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <Button type="button" size="sm" variant="ghost">
                                <Printer className="h-3.5 w-3.5" />
                                Receipt
                              </Button>
                            </a>
                          ) : null}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </section>
            ) : null}
          </div>
        ) : null}
      </div>
    </Shell>
  );
}
