import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/layout/shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { InvoiceDesk } from "@/components/checkout/invoice-desk";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { toast } from "sonner";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { cn, formatUsd } from "@/lib/utils";

export const Route = createFileRoute("/activate")({
  validateSearch: (s: Record<string, unknown>) => ({
    session_id:
      typeof s.session_id === "string"
        ? s.session_id
        : typeof s.sessionId === "string"
          ? s.sessionId
          : undefined,
  }),
  component: ActivatePage,
  head: () => ({
    meta: [
      { title: "Activate purchase | ExamHub" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

type DeliveryItem = {
  label: string;
  fileUrl: string | null;
  directUrl?: string | null;
  message: string | null;
  steps: string | null;
  instructions?: string | null;
  fileName?: string | null;
  hasUpload?: boolean;
  scopeKey?: string | null;
  os?: string | null;
};

type DeliveryByOs = {
  macos: DeliveryItem[];
  windows: DeliveryItem[];
};

type SessionPayload = {
  ok: boolean;
  payment: {
    sessionId: string;
    amountCents: number;
    productKey: string;
    productLabel: string | null;
    email: string | null;
    consumeCount: number;
    maxSerials: number;
    remainingSerials: number;
    subscriptionId?: string | null;
    subscriptionStatus?: string | null;
    cancelAtPeriodEnd?: boolean;
    currentPeriodEnd?: string | null;
    billingInterval?: string | null;
  };
  classification: {
    kind: string;
    exam?: string;
    tier?: string;
    flow: "os_serial" | "progress" | "proctor_serial";
  };
  existingProject: {
    token: string;
    progress: number;
    status: string;
    progressUrl: string;
  } | null;
  authCode?: string | null;
  driveUrl?: string | null;
  existingMachines?: Array<{
    id: string;
    keyName: string;
    status: string;
    os: string | null;
    productKey: string | null;
    expiresAt?: string | null;
    billingMode?: string | null;
    authCode?: string | null;
  }>;
  delivery?: DeliveryItem[];
  deliveryByOs?: DeliveryByOs;
};

type RecentPurchase = {
  sessionId: string;
  productKey: string;
  productLabel: string | null;
  amountCents: number;
  createdAt: string | null;
  isRecurring: boolean;
  billingInterval: string | null;
  authCode: string | null;
  driveUrl: string | null;
};

function isGoogleDriveUrl(url: string | null | undefined): boolean {
  return Boolean(url && /drive\.google\.com/i.test(url));
}

function DeliveryBlock({
  items,
  byOs,
  preferredOs,
  fallbackDriveUrl,
}: {
  items: DeliveryItem[];
  byOs?: DeliveryByOs | null;
  preferredOs?: "macos" | "windows" | null;
  fallbackDriveUrl?: string | null;
}) {
  const macos = byOs?.macos?.length
    ? byOs.macos
    : items.filter(
        (i) =>
          (i.os || "").includes("mac") || (i.scopeKey || "").includes("macos"),
      );
  const windows = byOs?.windows?.length
    ? byOs.windows
    : items.filter(
        (i) =>
          (i.os || "").includes("win") ||
          (i.scopeKey || "").includes("windows"),
      );
  const hasSplit = macos.length > 0 || windows.length > 0;
  const primary =
    preferredOs === "windows"
      ? windows
      : preferredOs === "macos"
        ? macos
        : [];
  const secondary =
    preferredOs === "windows"
      ? macos
      : preferredOs === "macos"
        ? windows
        : [];
  const fallback = items.length ? items : [...macos, ...windows];

  function renderList(list: DeliveryItem[], title: string) {
    if (!list.length) {
      if (fallbackDriveUrl) {
        return (
          <div className="space-y-2 rounded-xl border border-border/80 bg-white/70 p-3 dark:bg-surface">
            <p className="font-semibold text-fg">HiddenMac · Universal App</p>
            <div className="flex flex-wrap gap-2">
              <a
                href={fallbackDriveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-fg hover:opacity-90"
              >
                <Download className="h-4 w-4" />
                Download HiddenMac.zip (Google Drive)
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(fallbackDriveUrl)
                    .then(() => toast.success("Google Drive link copied"))
                    .catch(() => toast.error("Copy failed"));
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Drive link
              </Button>
            </div>
          </div>
        );
      }
      return (
        <p className="text-xs text-fg-muted">
          {title}: no build uploaded yet — admin can assign macOS / Windows files
          in Delivery.
        </p>
      );
    }
    return (
      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">
          {title}
        </p>
        {list.map((d, i) => {
          const href = d.fileUrl || d.directUrl || fallbackDriveUrl || null;
          const isDrive = isGoogleDriveUrl(href);
          return (
            <div
              key={`${title}-${i}`}
              className="space-y-2.5 rounded-xl border border-border/80 bg-white/90 p-3.5 dark:bg-surface"
            >
              <p className="font-semibold text-fg">{d.label}</p>
              {d.message ? (
                <p className="text-xs text-fg-muted">{d.message}</p>
              ) : null}
              {href ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-primary-fg hover:opacity-90 sm:w-auto"
                    >
                      <Download className="h-4 w-4" />
                      {d.fileName
                        ? `Download ${d.fileName}${isDrive ? " (Google Drive)" : ""}`
                        : isDrive
                          ? "Open Google Drive Download"
                          : "Download app"}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    {/^https?:\/\//i.test(href) ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void navigator.clipboard
                            .writeText(href)
                            .then(() =>
                              toast.success(
                                isDrive
                                  ? "Google Drive link copied"
                                  : "Download link copied",
                              ),
                            )
                            .catch(() => toast.error("Copy failed"));
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {isDrive ? "Copy Drive link" : "Copy link"}
                      </Button>
                    ) : null}
                  </div>
                  {/^https?:\/\//i.test(href) ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block break-all font-mono text-[11px] text-primary underline underline-offset-2"
                    >
                      {href}
                    </a>
                  ) : null}
                </div>
              ) : (
                <p className="text-xs text-muted">
                  Download link pending for this OS.
                </p>
              )}
              {d.instructions ? (
                <p className="whitespace-pre-wrap text-xs text-fg">
                  {d.instructions}
                </p>
              ) : null}
              {d.steps ? (
                <div className="space-y-1.5">
                  <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-bg-soft p-2.5 font-mono text-[11px] text-fg">
                    {d.steps}
                  </pre>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(d.steps!)
                        .then(() => toast.success("Terminal command copied"))
                        .catch(() => toast.error("Copy failed"));
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Terminal command
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  }

  if (!fallback.length && !hasSplit && !fallbackDriveUrl) {
    return (
      <p className="text-xs text-fg-muted">
        App download / steps appear here when admin sets delivery for your OS and
        tier (or the universal proctor pack).
      </p>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-green-200 bg-white/80 p-3.5 dark:bg-surface">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">
        Product download (Google Drive)
      </p>
      {preferredOs && (primary.length || secondary.length) ? (
        <>
          {renderList(
            primary.length ? primary : fallback,
            preferredOs === "macos"
              ? "Your platform · macOS"
              : "Your platform · Windows",
          )}
          {secondary.length ? (
            <details className="rounded-lg border border-border/70 p-2">
              <summary className="cursor-pointer text-xs font-semibold text-primary">
                Also available · {preferredOs === "macos" ? "Windows" : "macOS"}
              </summary>
              <div className="mt-2">
                {renderList(
                  secondary,
                  preferredOs === "macos" ? "Windows" : "macOS",
                )}
              </div>
            </details>
          ) : null}
        </>
      ) : hasSplit ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {renderList(macos, "macOS")}
          {renderList(windows, "Windows")}
        </div>
      ) : (
        renderList(fallback, "Download")
      )}
    </div>
  );
}

function ActivatePage() {
  const { isAdmin } = Route.useRouteContext();
  const { session_id: sessionFromUrl } = Route.useSearch();
  const { user } = useCurrentUserState();
  const [sessionId, setSessionId] = useState(sessionFromUrl || "");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SessionPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recentPurchases, setRecentPurchases] = useState<RecentPurchase[]>([]);

  const [os] = useState<"macos" | "windows" | null>(() => {
    if (typeof navigator === "undefined") return null;
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes("mac")) return "macos";
    if (ua.includes("win")) return "windows";
    return null;
  });
  const [retrying, setRetrying] = useState(false);
  const [exam, setExam] = useState<"sat" | "act" | "gmat" | "gre">("sat");
  const [done, setDone] = useState<{
    machine?: {
      keyName: string;
      status: string;
      os: string;
      productKey: string;
      expiresAt?: string | null;
      billingMode?: string | null;
    };
    authCode?: string | null;
    driveUrl?: string | null;
    delivery?: DeliveryItem[];
    deliveryByOs?: DeliveryByOs;
    remainingSerials?: number;
    progressUrl?: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const [contactMethod, setContactMethod] = useState("email");
  const [contactValue, setContactValue] = useState("");
  const [notes, setNotes] = useState("");
  const [invoiceRefresh, setInvoiceRefresh] = useState(0);

  const load = useCallback(async (sid: string, attempt = 0) => {
    if (!sid.trim()) return;
    setLoading(true);
    setError(null);
    setRetrying(attempt > 0);
    try {
      const res = await fetch(
        `/api/activate/session?session_id=${encodeURIComponent(sid.trim())}`,
        { credentials: "include" },
      );
      const json = await res.json();
      if (
        res.status === 402 &&
        attempt < 4 &&
        !sid.trim().startsWith("cs_sim_")
      ) {
        setRetrying(true);
        window.setTimeout(() => {
          void load(sid, attempt + 1);
        }, 2000);
        return;
      }
      if (!res.ok) throw new Error(json?.error || "Could not verify payment");
      const payload = json as SessionPayload;
      setData(payload);
      setRetrying(false);

      if (payload.existingProject?.progressUrl) {
        setDone({ progressUrl: payload.existingProject.progressUrl });
      } else if (
        payload.authCode ||
        payload.existingMachines?.some((m) => m.authCode)
      ) {
        const m = payload.existingMachines?.[0];
        const code =
          payload.authCode ||
          payload.existingMachines?.find((x) => x.authCode)?.authCode ||
          null;
        setDone({
          machine: m
            ? {
                keyName: m.keyName,
                status: m.status,
                os: m.os || "—",
                productKey: m.productKey || payload.payment.productKey,
                expiresAt: m.expiresAt ?? null,
                billingMode: m.billingMode ?? null,
              }
            : {
                keyName: "Auth code",
                status: "active",
                os: "—",
                productKey: payload.payment.productKey,
              },
          authCode: code,
          driveUrl: payload.driveUrl || null,
          delivery: payload.delivery || [],
          deliveryByOs: payload.deliveryByOs,
          remainingSerials: 0,
        });
      } else {
        setDone(null);
      }
      setLoading(false);
      setInvoiceRefresh((n) => n + 1);
    } catch (e) {
      setData(null);
      setDone(null);
      setRetrying(false);
      setError(e instanceof Error ? e.message : "Failed");
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionFromUrl) {
      setSessionId(sessionFromUrl);
      void load(sessionFromUrl);
    }
  }, [sessionFromUrl, load]);

  // If signed in and no session_id in URL, auto-load the buyer's verified paid Stripe purchases
  useEffect(() => {
    if (sessionFromUrl || !user) return;
    let cancelled = false;
    fetch("/api/account/subscription", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { purchases?: RecentPurchase[] } | null) => {
        if (!cancelled && Array.isArray(json?.purchases)) {
          setRecentPurchases(json.purchases);
        }
      })
      .catch(() => {
        /* ignore */
      });
    return () => {
      cancelled = true;
    };
  }, [sessionFromUrl, user]);

  const needsExamPick = useMemo(() => {
    if (!data) return false;
    const k = data.payment.productKey.toLowerCase();
    return ["standard", "pro", "premium"].includes(k);
  }, [data]);

  async function issueAuth(e?: React.FormEvent) {
    e?.preventDefault();
    if (!data) return;
    if (needsExamPick && !exam) {
      toast.error("Pick an exam");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/activate/session", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: data.payment.sessionId,
          action: "issue_auth",
          os: os || undefined,
          exam: needsExamPick ? exam : data.classification.exam,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Could not issue auth code");
      setDone({
        machine: json.machine,
        authCode: json.authCode || null,
        driveUrl: json.driveUrl || null,
        delivery: json.delivery,
        deliveryByOs: json.deliveryByOs,
        remainingSerials: 0,
      });
      toast.success("Auth code & Google Drive download ready");
      void load(data.payment.sessionId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setBusy(true);
    try {
      const res = await fetch("/api/activate/session", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: data.payment.sessionId,
          action: "create_project",
          contactMethod,
          contactValue,
          notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Could not create project");
      setDone({ progressUrl: json.progressUrl });
      setInvoiceRefresh((n) => n + 1);
      toast.success("Progress link ready");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Copy failed");
    }
  }

  const showExamPick =
    data &&
    (data.classification.flow === "os_serial" ||
      data.classification.flow === "proctor_serial") &&
    !done?.authCode &&
    needsExamPick;

  const isRecurring = Boolean(
    data?.payment.subscriptionId || done?.machine?.billingMode === "recurring",
  );
  const expiryIso =
    data?.payment.currentPeriodEnd || done?.machine?.expiresAt || null;

  return (
    <Shell isAdmin={isAdmin}>
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <Badge className="mb-2">Post-purchase</Badge>
        <h1 className="font-display text-3xl font-bold text-fg sm:text-4xl">
          Activate your purchase
        </h1>
        <p className="mt-2 text-sm text-fg-muted">
          Stripe verifies payment automatically. Software purchases unlock your{" "}
          <strong>whitelisted auth code</strong> and{" "}
          <strong>Google Drive download link</strong> immediately — enter the
          code in the HiddenMac app. Research / internship unlocks your live
          progress link.
        </p>

        {sessionId.trim() ? (
          <InvoiceDesk sessionId={sessionId.trim()} refreshKey={invoiceRefresh} />
        ) : null}

        {!sessionFromUrl && recentPurchases.length > 0 && !data ? (
          <Card className="mt-6 border-primary/25 bg-primary-soft/25">
            <CardHeader>
              <CardTitle className="text-base">
                Your verified Stripe purchases
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <p className="text-xs text-fg-muted">
                Select a purchase below to open your auth code, Google Drive download link, and receipt.
              </p>
              {recentPurchases.map((p) => (
                <div
                  key={p.sessionId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-fg">
                      {p.productLabel || p.productKey}
                    </p>
                    <p className="text-xs text-fg-muted">
                      {formatUsd(p.amountCents / 100)}
                      {p.isRecurring
                        ? ` / ${p.billingInterval || "week"}`
                        : " · one-time"}
                      {p.createdAt
                        ? ` · ${new Date(p.createdAt).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setSessionId(p.sessionId);
                      void load(p.sessionId);
                    }}
                  >
                    Open &amp; Download
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : null}

        {!sessionFromUrl ? (
          <Card className="mt-6">
            <CardContent className="space-y-3 p-5">
              <Label htmlFor="sid">Stripe session ID</Label>
              <Input
                id="sid"
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                placeholder="cs_live_… (from Stripe success URL)"
                className="font-mono text-xs"
              />
              <Button
                type="button"
                disabled={loading || !sessionId.trim()}
                onClick={() => void load(sessionId)}
              >
                {loading ? "Checking…" : "Verify payment"}
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {loading ? (
          <div className="mt-10 flex items-center justify-center gap-2 text-sm text-fg-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            {retrying
              ? "Waiting for Stripe payment confirmation…"
              : "Verifying payment with Stripe…"}
          </div>
        ) : null}

        {error ? (
          <Card className="mt-6 border-red-200 bg-red-50/80">
            <CardContent className="space-y-3 p-5 text-sm text-red-800">
              <p className="font-semibold">{error}</p>
              <p className="text-xs">
                If you just paid, wait a few seconds and retry — Stripe confirmation may still be landing.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => sessionId && void load(sessionId)}
              >
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {data && !loading ? (
          <div className="mt-6 space-y-4">
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Verified payment
                  </p>
                  <p className="font-display text-xl font-bold text-fg">
                    {formatUsd(data.payment.amountCents / 100)}
                    {isRecurring && data.payment.billingInterval
                      ? ` / ${data.payment.billingInterval}`
                      : ""}
                  </p>
                  <p className="text-xs text-fg-muted">
                    {data.payment.productLabel || data.payment.productKey}
                    {data.payment.email ? ` · ${data.payment.email}` : ""}
                  </p>
                </div>
                <Badge className="border-green-200 bg-green-100 text-green-800">
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                  Paid
                </Badge>
              </CardContent>
            </Card>

            {isRecurring ? (
              <Card className="border-primary/25 bg-primary-soft/25">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <div className="space-y-0.5">
                    <p className="flex items-center gap-1.5 font-semibold text-fg">
                      <RefreshCw className="h-4 w-4 text-primary" />
                      Recurring {data.payment.billingInterval || "weekly"} subscription
                      {data.payment.cancelAtPeriodEnd
                        ? " · canceling at period end"
                        : data.payment.subscriptionStatus
                          ? ` · ${data.payment.subscriptionStatus}`
                          : ""}
                    </p>
                    <p className="text-xs text-fg-muted">
                      {expiryIso
                        ? data.payment.cancelAtPeriodEnd
                          ? `Access stays active until ${new Date(expiryIso).toLocaleString()}, then expires automatically.`
                          : `Current paid period through ${new Date(expiryIso).toLocaleString()}. Auto-renews until canceled.`
                        : "Auto-whitelisted while active. Cancel anytime in Account Settings."}
                    </p>
                  </div>
                  <Link to="/account">
                    <Button type="button" size="sm" variant="outline">
                      <Settings className="h-3.5 w-3.5" />
                      Manage / Cancel
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ) : null}

            {done?.progressUrl ? (
              <Card className="border-primary/30">
                <CardHeader>
                  <CardTitle className="text-base">Your progress link</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-fg-muted">
                    Bookmark this page. Admin updates the bar and attaches your
                    file when ready — delivery unlocks at 100%.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={done.progressUrl}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-fg"
                    >
                      Open progress
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void copy(done.progressUrl!)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy link
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            {done?.machine ? (
              <Card className="border-green-200 bg-green-50/50">
                <CardHeader>
                  <CardTitle className="text-base text-green-900">
                    Whitelisted &amp; Ready · {done.machine.status}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm text-green-900">
                  <p>
                    <strong>{done.machine.keyName}</strong>
                    {done.machine.productKey
                      ? ` · ${done.machine.productKey}`
                      : ""}
                    {expiryIso
                      ? ` · active through ${new Date(expiryIso).toLocaleString()}`
                      : " · lifetime access"}
                  </p>

                  <div className="space-y-2 rounded-xl border border-green-300 bg-white/90 p-3.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-muted">
                      Your Whitelisted Auth Code
                    </p>
                    {done.authCode ? (
                      <>
                        <code className="block break-all rounded-lg bg-bg-soft px-3 py-2 font-mono text-xs text-fg">
                          {done.authCode}
                        </code>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void copy(done.authCode!)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copy auth code
                        </Button>
                        <p className="text-[11px] text-fg-muted">
                          Download HiddenMac below, open the app, and paste this auth code to activate immediately.
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-fg-muted">
                        Auth code unavailable — contact support with your session ID.
                      </p>
                    )}
                  </div>

                  <DeliveryBlock
                    items={done.delivery || data.delivery || []}
                    byOs={done.deliveryByOs || data.deliveryByOs}
                    fallbackDriveUrl={done.driveUrl || data.driveUrl}
                    preferredOs={
                      done.machine?.os === "windows"
                        ? "windows"
                        : done.machine?.os === "macos"
                          ? "macos"
                          : os
                    }
                  />
                </CardContent>
              </Card>
            ) : null}

            {data.classification.flow === "progress" && !done?.progressUrl ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {data.classification.kind === "internship"
                      ? "Internship"
                      : "Research paper"}{" "}
                    · contact
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={createProject} className="space-y-4">
                    <p className="text-sm text-fg-muted">
                      We generate a private progress link. Admin moves the bar
                      and attaches delivery when finished.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Contact method</Label>
                        <Select
                          value={contactMethod}
                          onChange={(e) => setContactMethod(e.target.value)}
                        >
                          <option value="email">Email</option>
                          <option value="discord">Discord</option>
                          <option value="instagram">Instagram</option>
                          <option value="telegram">Telegram</option>
                          <option value="whatsapp">WhatsApp</option>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Contact</Label>
                        <Input
                          required
                          value={contactValue}
                          onChange={(e) => setContactValue(e.target.value)}
                          placeholder="@you or email"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Notes (optional)</Label>
                      <Textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="min-h-[72px]"
                        placeholder="Subject, field, deadline…"
                      />
                    </div>
                    <Button type="submit" disabled={busy} className="w-full">
                      {busy ? "Creating…" : "Create progress link"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ) : null}

            {showExamPick ? (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    Choose your exam
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form
                    onSubmit={(e) => void issueAuth(e)}
                    className="space-y-5"
                  >
                    <p className="text-sm text-fg-muted">
                      Pick which exam pathway your auth code should unlock. Your
                      Google Drive download will unlock immediately after.
                    </p>
                    <div className="space-y-2">
                      <Label>Exam</Label>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {(["sat", "act", "gmat", "gre"] as const).map((x) => (
                          <button
                            key={x}
                            type="button"
                            onClick={() => setExam(x)}
                            className={cn(
                              "rounded-xl border px-3 py-3 text-sm font-bold uppercase",
                              exam === x
                                ? "border-primary bg-primary-soft text-primary"
                                : "border-border bg-surface text-fg-muted",
                            )}
                          >
                            {x}
                          </button>
                        ))}
                      </div>
                    </div>
                    <Button type="submit" disabled={busy} className="w-full">
                      {busy ? "Issuing…" : "Get auth code & download"}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ) : null}

            {data &&
            (data.classification.flow === "os_serial" ||
              data.classification.flow === "proctor_serial") &&
            !done?.authCode &&
            !showExamPick ? (
              <Card>
                <CardContent className="space-y-3 p-5">
                  <p className="text-sm text-fg-muted">
                    Preparing your whitelisted auth code &amp; download…
                  </p>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => void issueAuth()}
                  >
                    {busy ? "Issuing…" : "Get auth code & download"}
                  </Button>
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-xs text-muted">
          <Link to="/orders" className="font-semibold text-primary hover:underline">
            My Dashboard &amp; Purchases
          </Link>
          <span>·</span>
          <Link to="/account" className="font-semibold text-primary hover:underline">
            Manage Subscriptions
          </Link>
          <span>·</span>
          <span>Need help? Message support on Telegram from the header.</span>
        </div>
      </div>
    </Shell>
  );
}
