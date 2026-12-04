import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  MessageSquare,
  PlayCircle,
  Sparkles,
  Star,
  Ticket,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Shell } from "@/components/layout/shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getMyDashboard, submitReview } from "@/lib/server/fns";
import { formatUsd } from "@/lib/core/payments";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/orders")({
  head: () => ({ meta: [{ title: "My dashboard | ExamHub" }, { name: "robots", content: "noindex" }] }),
  component: OrdersPage,
});

type Dashboard = Awaited<ReturnType<typeof getMyDashboard>>;

const STATUS: Record<string, { label: string; variant: "success" | "warning" | "danger" | "neutral" }> = {
  paid: { label: "Active", variant: "success" },
  pending: { label: "Payment processing", variant: "warning" },
  needs_review: { label: "Being reviewed", variant: "warning" },
  refunded: { label: "Refunded", variant: "neutral" },
  revoked: { label: "Revoked", variant: "danger" },
  failed: { label: "Payment failed", variant: "danger" },
};

const KIND_ICON = { link: ExternalLink, practice: BookOpen, video: PlayCircle, community: Users } as const;

function fmtBytes(n: number) {
  if (n > 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

function Paragraphs({ text }: { text: string }) {
  return (
    <div className="prose-plain text-sm leading-relaxed text-fg">
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i} className="whitespace-pre-line">{p}</p>
      ))}
    </div>
  );
}

function OrdersPage() {
  const { user, isPending } = useCurrentUserState();
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (isPending || !userId) return;
    getMyDashboard()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load your dashboard"));
  }, [userId, isPending]);

  if (!isPending && !user) {
    return (
      <Shell>
        <div className="mx-auto max-w-md px-4 py-24 text-center">
          <h1 className="text-2xl font-extrabold">Sign in to see your packages</h1>
          <p className="mt-2 text-sm text-fg-muted">Use the email you checked out with.</p>
          <Button asChild className="mt-6">
            <Link to="/login" search={{ redirect: "/orders" }}>Sign in</Link>
          </Button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-primary">Student dashboard</p>
            <h1 className="mt-1 text-3xl font-extrabold">Your SAT prep</h1>
            {data?.email ? <p className="mt-1 text-sm text-fg-muted">Signed in as {data.email}</p> : null}
          </div>
          {data?.isAdmin ? (
            <Button asChild variant="secondary" size="sm">
              <Link to="/admin">Open admin</Link>
            </Button>
          ) : null}
        </div>


        <RedeemCode onRedeemed={() => { void getMyDashboard().then(setData); }} />

        {error ? <p className="mt-8 rounded-xl bg-danger-soft p-4 text-sm text-danger">{error}</p> : null}

        {!data && !error ? (
          <div className="mt-10 space-y-4">
            {[0, 1].map((i) => (
              <div key={i} className="h-40 animate-pulse rounded-2xl bg-bg-soft" />
            ))}
          </div>
        ) : null}

        {data && data.deliveries.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-border-strong bg-surface p-10 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-primary" />
            <h2 className="mt-3 text-xl font-bold">No active package yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-fg-muted">
              Bought a package with a different email? Open the link from your Stripe receipt while signed in, or
              contact support and we'll link it for you.
            </p>
            <Button asChild className="mt-6">
              <Link to="/pricing">See packages</Link>
            </Button>
          </div>
        ) : null}

        {data?.deliveries.map((d) => {
          const pkg = data.packages?.find((p) => p.tier === d.tier);
          const empty = !d.welcomeText && !d.setupInstructions && !d.resources.length && !d.files.length;
          return (
            <section key={d.tier} className="mt-10 overflow-hidden rounded-3xl border border-border bg-surface shadow-[var(--shadow-card)]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-gradient-to-r from-primary-soft to-accent-soft px-6 py-5">
                <div>
                  <h2 className="text-xl font-extrabold">{pkg?.name ?? `SAT ${d.tier}`}</h2>
                  <p className="text-sm text-fg-muted">{pkg?.tagline}</p>
                </div>
                <Badge variant="success">Active</Badge>
              </div>
              <div className="grid gap-8 p-6 lg:grid-cols-[1.3fr_1fr]">
                <div className="space-y-6">
                  {empty ? (
                    <p className="text-sm text-fg-muted">
                      Your package is active. Your materials are being prepared and will appear here shortly.
                    </p>
                  ) : null}
                  {d.welcomeText ? (
                    <div>
                      <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted">Welcome</h3>
                      <Paragraphs text={d.welcomeText} />
                    </div>
                  ) : null}
                  {d.setupInstructions ? (
                    <div className="rounded-2xl border border-border bg-surface-2 p-5">
                      <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted">Setup steps</h3>
                      <Paragraphs text={d.setupInstructions} />
                    </div>
                  ) : null}
                </div>
                <div className="space-y-6">
                  {d.resources.length ? (
                    <div>
                      <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted">Resources</h3>
                      <ul className="space-y-2">
                        {d.resources.map((r, i) => {
                          const Icon = KIND_ICON[r.kind] ?? ExternalLink;
                          return (
                            <li key={i}>
                              <a
                                href={r.url}
                                target="_blank"
                                rel="noopener noreferrer nofollow"
                                className="flex items-start gap-3 rounded-xl border border-border px-4 py-3 text-sm hover:border-primary/40 hover:bg-bg-soft"
                              >
                                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                                <span>
                                  <span className="font-semibold text-fg">{r.label}</span>
                                  {r.note ? <span className="block text-xs text-fg-muted">{r.note}</span> : null}
                                </span>
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ) : null}
                  {d.files.length ? (
                    <div>
                      <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted">Study files</h3>
                      <ul className="space-y-2">
                        {d.files.map((f) => (
                          <li key={f.id}>
                            <a
                              href={"downloadUrl" in f && typeof f.downloadUrl === "string" ? f.downloadUrl : `/api/delivery/file/${f.id}`}
                              className="flex items-center gap-3 rounded-xl border border-border px-4 py-3 text-sm hover:border-primary/40 hover:bg-bg-soft"
                            >
                              <FileText className="h-4 w-4 shrink-0 text-primary" />
                              <span className="min-w-0 flex-1 truncate font-medium">{f.fileName}</span>
                              <span className="text-xs text-muted">{fmtBytes(f.sizeBytes)}</span>
                              <Download className="h-4 w-4 text-fg-muted" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </div>
            </section>
          );
        })}

        {data && data.orders.length ? (
          <section className="mt-12">
            <h2 className="text-lg font-bold">Order history</h2>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-surface">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="bg-surface-2 text-left text-fg-muted">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Package</th>
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-5 py-3 font-semibold">Amount</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.orders.map((o) => (
                    <tr key={o.id} className="border-t border-border">
                      <td className="px-5 py-3 font-medium">{o.tier ? (data.packages?.find((p) => p.tier === o.tier)?.name ?? `SAT ${o.tier}`) : "SAT package"}</td>
                      <td className="px-5 py-3 text-fg-muted">{new Date(o.paidAt ?? o.createdAt).toLocaleDateString()}</td>
                      <td className="px-5 py-3 text-fg-muted">{o.amountCents ? formatUsd(o.amountCents) : "—"}</td>
                      <td className="px-5 py-3">
                        <Badge variant={STATUS[o.status]?.variant ?? "neutral"}>{STATUS[o.status]?.label ?? o.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {data && data.deliveries.length ? <ReviewForm initial={data.review} /> : null}
      </div>
    </Shell>
  );
}


function RedeemCode({ onRedeemed }: { onRedeemed: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    try {
      const r = await fetch("/api/access-codes/redeem", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code: code.trim() }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.error || "Could not redeem this code");
      toast.success(`Unlocked ${body.tier} — it's on your dashboard now.`);
      setCode("");
      onRedeemed();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not redeem this code");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5 sm:flex-row sm:items-end">
      <div className="flex-1">
        <Label htmlFor="access-code" className="flex items-center gap-2 text-sm font-semibold">
          <Ticket className="h-4 w-4 text-primary" /> Have an access code?
        </Label>
        <Input
          id="access-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="EH-XXXX-XXXX-XXXX"
          autoComplete="off"
          spellCheck={false}
          className="mt-2 font-mono uppercase"
        />
      </div>
      <Button type="submit" disabled={busy || !code.trim()}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Redeem"}
      </Button>
    </form>
  );
}

function ReviewForm({ initial }: { initial: Dashboard["review"] }) {
  const [rating, setRating] = useState(initial?.rating ?? 5);
  const [displayName, setDisplayName] = useState(initial?.displayName ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(initial?.status ?? null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await submitReview({ data: { rating, displayName, body } });
      setStatus(r.status);
      toast.success("Thanks! Your review will appear once it's approved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save review");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mt-12 rounded-3xl border border-border bg-surface p-6">
      <div className="flex items-center gap-2">
        <MessageSquare className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-bold">Review ExamHub</h2>
        {status ? (
          <Badge variant={status === "approved" ? "success" : status === "hidden" ? "neutral" : "warning"} className="ml-auto">
            {status === "approved" ? "Published" : status === "hidden" ? "Not published" : "Awaiting approval"}
          </Badge>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-fg-muted">Verified purchase reviews only. Edits go back for approval.</p>
      <form onSubmit={onSubmit} className="mt-5 grid gap-4">
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} stars`} className="p-0.5">
              <Star className={cn("h-6 w-6", n <= rating ? "fill-warning text-warning" : "text-border-strong")} />
            </button>
          ))}
          <span className="ml-2 text-sm text-fg-muted">{rating}/5</span>
        </div>
        <div className="grid gap-2 sm:max-w-xs">
          <Label htmlFor="rv-name">Display name</Label>
          <Input id="rv-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} minLength={2} maxLength={40} required placeholder="e.g. Sara K." />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rv-body">Your review</Label>
          <Textarea id="rv-body" value={body} onChange={(e) => setBody(e.target.value)} minLength={20} maxLength={1200} required placeholder="What helped you most?" />
        </div>
        <div>
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : null} Submit review
          </Button>
        </div>
      </form>
    </section>
  );
}
