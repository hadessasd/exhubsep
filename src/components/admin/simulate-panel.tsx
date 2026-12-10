import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  FlaskConical,
  KeyRound,
  Loader2,
  Play,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { cn, formatUsd } from "@/lib/utils";
import { BuyerPreviewCard } from "@/components/admin/buyer-preview-modal";

type Preset = {
  id: string;
  amountCents: number;
  productKey: string;
  label: string;
  kind?: "software" | "bare_tier" | "proctor_weekly" | "progress";
  billingMode?: "one_time" | "recurring";
};

type DeliveryAsset = {
  label: string;
  fileUrl: string | null;
  message: string | null;
  steps: string | null;
  fileName?: string | null;
  os?: string | null;
};

type SimResult = {
  ok: boolean;
  simulated?: boolean;
  action?: string;
  invoiceNumber?: string | null;
  payment?: {
    sessionId: string;
    productKey: string;
    amountCents: number;
    email: string | null;
    subscriptionId?: string | null;
  };
  activateUrl?: string;
  progressUrl?: string;
  authCode?: string | null;
  machine?: {
    id: string;
    keyName: string;
    status: string;
    os: string;
    productKey: string;
    expiresAt?: string | null;
    billingMode?: string;
    source?: string;
  };
  delivery?: DeliveryAsset[];
  deliveryByOs?: {
    macos: DeliveryAsset[];
    windows: DeliveryAsset[];
  };
  project?: {
    id: string;
    token: string;
    kind: string;
    progress: number;
    status: string;
  };
  hint?: string;
  error?: string;
};

type VerifyProbe = {
  status: number;
  ok: boolean;
  payload: Record<string, unknown>;
};

const FALLBACK_PRESETS: Preset[] = [
  { id: "sat-pro", label: "SAT Pro", amountCents: 45000, productKey: "sat-pro", kind: "software", billingMode: "one_time" },
  { id: "sat-premium", label: "SAT Premium", amountCents: 89000, productKey: "sat-premium", kind: "software", billingMode: "one_time" },
  { id: "act-pro", label: "ACT Pro", amountCents: 45000, productKey: "act-pro", kind: "software", billingMode: "one_time" },
  { id: "proctor-weekly", label: "Universal Proctor Weekly", amountCents: 1799, productKey: "proctor-universal-proctor-bypass", kind: "proctor_weekly", billingMode: "recurring" },
  { id: "research", label: "Research paper", amountCents: 80000, productKey: "research", kind: "progress", billingMode: "one_time" },
  { id: "internship", label: "Internship placement", amountCents: 75000, productKey: "internship", kind: "progress", billingMode: "one_time" },
];

export function SimulatePanel() {
  const [presets, setPresets] = useState<Preset[]>(FALLBACK_PRESETS);
  const [product, setProduct] = useState("sat-pro");
  const [email, setEmail] = useState("sim-buyer@examhub.local");
  const [action, setAction] = useState<"payment_only" | "whitelist" | "progress">(
    "whitelist",
  );
  const [os, setOs] = useState<"macos" | "windows">("macos");
  const [exam, setExam] = useState<"sat" | "act" | "gre" | "gmat">("sat");
  const [contactMethod, setContactMethod] = useState("discord");
  const [contactValue, setContactValue] = useState("@sim_buyer");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SimResult | null>(null);
  const [probing, setProbing] = useState(false);
  const [probe, setProbe] = useState<VerifyProbe | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/simulate", { credentials: "include" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed");
      if (Array.isArray(data.presets) && data.presets.length) {
        setPresets(data.presets);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load presets");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activePreset =
    presets.find((p) => p.id === product) || presets[0] || FALLBACK_PRESETS[0]!;
  const isProgress = activePreset.kind === "progress" || product === "research" || product === "internship";
  const isBareTier = activePreset.kind === "bare_tier" || ["standard", "pro", "premium"].includes(product);
  const isSoftware = !isProgress;

  useEffect(() => {
    if (isProgress && action === "whitelist") {
      setAction("progress");
    }
    if (isSoftware && action === "progress") {
      setAction("whitelist");
    }
  }, [isProgress, isSoftware, action]);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    setProbe(null);
    try {
      const res = await fetch("/api/admin/simulate", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          product,
          email,
          action,
          os,
          exam: isBareTier ? exam : undefined,
          contactMethod,
          contactValue,
          notes,
        }),
      });
      const data = (await res.json()) as SimResult;
      if (!res.ok) throw new Error(data?.error || "Simulation failed");
      setResult(data);
      toast.success(
        action === "whitelist"
          ? "Simulated payment + active auth code issued"
          : action === "progress"
            ? "Simulated payment + progress link created"
            : "Simulated paid session ready — open Activate",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function testAuthKey(authKey: string, category: string) {
    setProbing(true);
    setProbe(null);
    try {
      const res = await fetch("/api/whitelist/activate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          authKey,
          category: category || "sat",
          hostname: "Admin-Simulator-Mac.local",
          os: "macos",
          approxLocation: "Admin Simulator",
        }),
      });
      const payload = (await res.json()) as Record<string, unknown>;
      setProbe({ status: res.status, ok: res.ok && payload.authorized === true, payload });
      if (res.ok && payload.authorized === true) {
        toast.success("Live verify passed (HTTP 200 · authorized: true)");
      } else {
        toast.error(String(payload.error || `HTTP ${res.status}`));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verify probe failed");
    } finally {
      setProbing(false);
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

  return (
    <div className="space-y-6">
      <BuyerPreviewCard />

      <div>
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-fg">
          <FlaskConical className="h-5 w-5 text-primary" />
          Payment &amp; whitelist simulator
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-fg-muted">
          Test the entire Stripe → Invoice → Activate → HiddenMac auth-key flow
          end-to-end with zero real charges. Simulated sessions verify cleanly on{" "}
          <code className="font-mono text-xs">/activate</code> and appear in
          Admin → Payments &amp; Machines.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          {
            title: "1 · Pay + issue auth code",
            body: "Creates paid session, invoice record, and active 48-hex auth code ready to test live.",
          },
          {
            title: "2 · Payment only → Activate",
            body: "Simulates landing on /activate straight from Stripe checkout (tests auto-issue & exam picker).",
          },
          {
            title: "3 · Pay + progress",
            body: "Research / internship simulation: generates private buyer progress portal immediately.",
          },
        ].map((c) => (
          <Card key={c.title}>
            <CardContent className="p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-primary">
                {c.title}
              </p>
              <p className="mt-1 text-sm text-fg-muted">{c.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Run simulation</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={run} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Product preset</Label>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProduct(p.id)}
                    className={cn(
                      "rounded-xl border px-3 py-2.5 text-left text-xs transition",
                      product === p.id
                        ? "border-primary bg-primary-soft text-primary shadow-sm"
                        : "border-border bg-surface text-fg-muted hover:border-primary/40",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-fg">{p.label}</span>
                      <span className="font-semibold">
                        {formatUsd(p.amountCents / 100)}
                        {p.billingMode === "recurring" ? "/wk" : ""}
                      </span>
                    </div>
                    <span className="mt-0.5 block truncate font-mono text-[10px] opacity-70">
                      {p.productKey}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sim-email">Buyer email</Label>
              <Input
                id="sim-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Simulation mode</Label>
              <div className="flex flex-wrap gap-2">
                {isSoftware ? (
                  <button
                    type="button"
                    onClick={() => setAction("whitelist")}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-xs font-bold transition",
                      action === "whitelist"
                        ? "border-primary bg-primary text-primary-fg"
                        : "border-border bg-surface text-fg-muted hover:border-primary/40",
                    )}
                  >
                    Pay + issue auth code
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setAction("payment_only")}
                  className={cn(
                    "rounded-xl border px-3 py-2 text-xs font-bold transition",
                    action === "payment_only"
                      ? "border-primary bg-primary text-primary-fg"
                      : "border-border bg-surface text-fg-muted hover:border-primary/40",
                  )}
                >
                  Payment only → Activate
                </button>
                {isProgress ? (
                  <button
                    type="button"
                    onClick={() => setAction("progress")}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-xs font-bold transition",
                      action === "progress"
                        ? "border-primary bg-primary text-primary-fg"
                        : "border-border bg-surface text-fg-muted hover:border-primary/40",
                    )}
                  >
                    Pay + progress link
                  </button>
                ) : null}
              </div>
            </div>

            {action === "whitelist" ? (
              <>
                {isBareTier ? (
                  <div className="space-y-1.5">
                    <Label>Exam family (for bare tier)</Label>
                    <div className="grid grid-cols-4 gap-2">
                      {(["sat", "act", "gre", "gmat"] as const).map((x) => (
                        <button
                          key={x}
                          type="button"
                          onClick={() => setExam(x)}
                          className={cn(
                            "rounded-xl border py-2 text-xs font-bold uppercase",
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
                ) : null}
                <div className="space-y-1.5">
                  <Label>Preferred buyer OS</Label>
                  <div className="flex gap-2">
                    {(["macos", "windows"] as const).map((x) => (
                      <button
                        key={x}
                        type="button"
                        onClick={() => setOs(x)}
                        className={cn(
                          "flex-1 rounded-xl border py-2 text-sm font-bold capitalize",
                          os === x
                            ? "border-primary bg-primary-soft text-primary"
                            : "border-border bg-surface text-fg-muted",
                        )}
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : null}

            {action === "progress" ? (
              <>
                <div className="space-y-1.5">
                  <Label>Contact method</Label>
                  <select
                    className="flex h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm"
                    value={contactMethod}
                    onChange={(e) => setContactMethod(e.target.value)}
                  >
                    <option value="email">Email</option>
                    <option value="discord">Discord</option>
                    <option value="instagram">Instagram</option>
                    <option value="telegram">Telegram</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Contact</Label>
                  <Input
                    required
                    value={contactValue}
                    onChange={(e) => setContactValue(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Notes</Label>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="min-h-[60px]"
                    placeholder="Optional"
                  />
                </div>
              </>
            ) : null}

            <div className="sm:col-span-2">
              <Button type="submit" disabled={busy} className="w-full sm:w-auto">
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running simulation…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Run simulation
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {result?.ok ? (
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2 text-base text-emerald-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Simulation complete
              <Badge className="border-emerald-200 bg-emerald-100 text-emerald-800">
                no real charge
              </Badge>
              {result.invoiceNumber ? (
                <Badge variant="outline" className="font-mono text-[11px]">
                  {result.invoiceNumber}
                </Badge>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-emerald-950">
            {result.payment ? (
              <div className="rounded-xl border border-emerald-200 bg-white/90 p-3 font-mono text-xs">
                <div className="break-all">
                  session: <strong>{result.payment.sessionId}</strong>
                </div>
                <div className="mt-1 text-fg-muted">
                  product: {result.payment.productKey} ·{" "}
                  {formatUsd(result.payment.amountCents / 100)} ·{" "}
                  {result.payment.email}
                  {result.payment.subscriptionId
                    ? ` · sub: ${result.payment.subscriptionId}`
                    : ""}
                </div>
              </div>
            ) : null}

            {result.authCode ? (
              <div className="space-y-2.5 rounded-xl border border-emerald-300 bg-white p-3.5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-800">
                    <KeyRound className="h-3.5 w-3.5" />
                    Active 48-hex Auth Code
                  </p>
                  {result.machine ? (
                    <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">
                      {result.machine.productKey.toUpperCase()} · {result.machine.status}
                      {result.machine.billingMode === "recurring" ? " · recurring" : ""}
                    </Badge>
                  ) : null}
                </div>
                <code className="block break-all rounded-lg bg-bg-soft px-3 py-2 font-mono text-xs text-fg">
                  {result.authCode}
                </code>
                {result.machine?.expiresAt ? (
                  <p className="text-[11px] text-fg-muted">
                    Expires: {new Date(result.machine.expiresAt).toLocaleString()}
                  </p>
                ) : (
                  <p className="text-[11px] text-fg-muted">
                    One-time license · active until revoked in Admin → Machines
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void copy(result.authCode!)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy auth code
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={probing}
                    onClick={() =>
                      void testAuthKey(
                        result.authCode!,
                        result.machine?.productKey || "sat",
                      )
                    }
                  >
                    {probing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    Test Verify Key Live
                  </Button>
                </div>

                {probe ? (
                  <div
                    className={cn(
                      "mt-2 rounded-xl border p-3 font-mono text-[11px]",
                      probe.ok
                        ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                        : "border-red-200 bg-red-50 text-red-900",
                    )}
                  >
                    <div className="mb-1 flex items-center gap-1.5 font-sans text-xs font-bold">
                      {probe.ok ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-red-600" />
                      )}
                      POST /api/whitelist/activate → HTTP {probe.status}
                    </div>
                    <pre className="overflow-x-auto whitespace-pre-wrap">
                      {JSON.stringify(probe.payload, null, 2)}
                    </pre>
                  </div>
                ) : null}
              </div>
            ) : null}

            {result.delivery?.length ? (
              <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-white/90 p-3">
                <p className="text-xs font-bold uppercase text-muted">
                  Delivery attached
                </p>
                {result.delivery.map((d, i) => (
                  <div key={i} className="text-xs">
                    <p className="font-semibold text-fg">{d.label}</p>
                    {d.fileUrl ? (
                      <a
                        href={d.fileUrl}
                        className="break-all text-primary hover:underline"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {d.fileName || d.fileUrl}
                      </a>
                    ) : (
                      <span className="text-muted">No file uploaded yet</span>
                    )}
                  </div>
                ))}
              </div>
            ) : null}

            {result.progressUrl ? (
              <div className="flex flex-wrap gap-2">
                <a
                  href={result.progressUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-primary-fg"
                >
                  Open progress portal
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copy(result.progressUrl!)}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy URL
                </Button>
              </div>
            ) : null}

            {result.activateUrl ? (
              <div className="flex flex-wrap gap-2">
                <a
                  href={result.activateUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-primary bg-primary-soft px-4 py-2 text-sm font-bold text-primary"
                >
                  Open Activate (buyer view)
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copy(result.activateUrl!)}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Activate URL
                </Button>
              </div>
            ) : null}

            {result.hint ? (
              <p className="text-xs text-fg-muted">{result.hint}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
