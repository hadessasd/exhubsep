import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/layout/shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/progress/$token")({
  component: ProgressPage,
  head: () => ({
    meta: [
      { title: "Live Order Tracking | ExamHub" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

type ProgressData = {
  kind: string;
  title: string | null;
  progress: number;
  status: string;
  notes?: string | null;
  adminMessage: string | null;
  deliveryUrl: string | null;
  createdAt?: string;
  updatedAt?: string;
};

function milestonesFor(kind: string) {
  if (kind === "internship") {
    return [
      { pct: 0, label: "Order Confirmed & Profile Intake" },
      { pct: 25, label: "Local Employer Scan & Shortlisting" },
      { pct: 50, label: "Hiring Manager Outreach & Interview Prep" },
      { pct: 75, label: "Offer Terms & Onboarding Verification" },
      { pct: 100, label: "Placement Confirmed & Docs Delivered" },
    ];
  }
  return [
    { pct: 0, label: "Order Confirmed & Topic Assignment" },
    { pct: 25, label: "Literature Matrix & Methodology Design" },
    { pct: 50, label: "Full Manuscript & Empirical Analysis" },
    { pct: 75, label: "Quality, Plagiarism & Publisher Formatting" },
    { pct: 100, label: "Final Deliverable & Publication Kit Ready" },
  ];
}

function ProgressPage() {
  const { token } = Route.useParams();
  const { isAdmin } = Route.useRouteContext();
  const [data, setData] = useState<ProgressData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/progress/${encodeURIComponent(token)}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Tracking link not found");
        if (!cancelled) setData(json);
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Failed to load");
      }
    }
    void load();
    const t = setInterval(() => void load(), 20000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [token]);

  async function copyTrackingUrl() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast.success("Tracking link copied — bookmark it anytime");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Copy the URL from your browser address bar");
    }
  }

  const milestones = milestonesFor(data?.kind || "internship");

  return (
    <Shell isAdmin={isAdmin}>
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge className="mb-2">Live Order Tracking</Badge>
            <h1 className="font-display text-2xl font-bold text-fg sm:text-3xl">
              {data?.title || "Your Order Progress"}
            </h1>
            <p className="mt-1 text-sm capitalize text-fg-muted">
              {data?.kind || "service"} · auto-refreshes every 20 seconds
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={copyTrackingUrl}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied link" : "Copy tracking link"}
          </Button>
        </div>

        {error ? (
          <Card className="mt-6 border-red-200">
            <CardContent className="p-5 text-sm text-red-700">{error}</CardContent>
          </Card>
        ) : !data ? (
          <div className="mt-10 flex justify-center text-fg-muted">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <Card className="comic-panel bg-surface">
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    Fulfillment Progress
                  </span>
                  <Badge variant="outline" className="capitalize">
                    {data.status.replace("_", " ")}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <div className="mb-2 flex justify-between text-sm font-bold">
                    <span className="text-fg-muted">Overall Completion</span>
                    <span className="text-primary">{data.progress}%</span>
                  </div>
                  <div className="h-3.5 overflow-hidden rounded-full bg-bg-soft">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-500 transition-all duration-700"
                      style={{ width: `${Math.max(6, Math.min(100, data.progress))}%` }}
                    />
                  </div>
                </div>

                {/* Milestone Timeline */}
                <ol className="space-y-2.5">
                  {milestones.map((step, i) => {
                    const reached = data.progress >= step.pct;
                    const active =
                      reached &&
                      (i === milestones.length - 1 ||
                        data.progress < milestones[i + 1]!.pct);
                    return (
                      <li
                        key={step.label}
                        className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm ${
                          active
                            ? "border-primary bg-primary-soft/45 font-semibold text-fg"
                            : reached
                              ? "border-emerald-200 bg-emerald-50/50 text-emerald-900"
                              : "border-border bg-bg-soft/40 text-fg-muted"
                        }`}
                      >
                        {reached ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Clock className="h-4 w-4 shrink-0 text-muted" />
                        )}
                        <span className="flex-1">{step.label}</span>
                        <span className="font-mono text-[11px] opacity-75">
                          {step.pct}%
                        </span>
                      </li>
                    );
                  })}
                </ol>

                {data.adminMessage ? (
                  <div className="rounded-xl border border-primary/25 bg-primary-soft/40 px-4 py-3 text-sm text-fg">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                      Latest Specialist Update
                    </p>
                    <p className="mt-1">{data.adminMessage}</p>
                  </div>
                ) : null}

                {data.notes ? (
                  <div className="rounded-xl border border-border bg-bg-soft/50 px-4 py-3 text-xs text-fg-muted">
                    <p className="font-bold uppercase tracking-wider text-fg">
                      Order Configuration
                    </p>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                      {data.notes}
                    </p>
                  </div>
                ) : null}

                {data.deliveryUrl && data.progress >= 100 ? (
                  <a
                    href={data.deliveryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-fg hover:opacity-90"
                  >
                    Open Final Delivery Package
                    <ExternalLink className="h-4 w-4" />
                  </a>
                ) : data.progress < 100 ? (
                  <p className="text-center text-xs text-muted">
                    Final deliverable link unlocks automatically at 100%. Save
                    this private tracking URL to check status anytime.
                  </p>
                ) : (
                  <p className="text-center text-xs text-muted">
                    Marked complete — final link is being finalized by your
                    specialist.
                  </p>
                )}

                {data.updatedAt ? (
                  <p className="text-center text-[11px] text-muted">
                    Last updated {new Date(data.updatedAt).toLocaleString()}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        )}

        <p className="mt-8 text-center text-xs text-muted">
          <Link
            to="/orders"
            search={{ placed: undefined, tab: undefined }}
            className="text-primary hover:underline"
          >
            My Orders
          </Link>
          {" · "}
          <Link to="/" className="text-primary hover:underline">
            ← ExamHub Home
          </Link>
        </p>
      </div>
    </Shell>
  );
}
