import { useCallback, useEffect, useState } from "react";
import { Copy, Download, ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";

type Sale = {
  id: string;
  invoiceNumber: string;
  acceptedAt: string;
  productKey: string;
  productName: string;
  amountCents: number;
  currency: string;
  customerEmail: string | null;
  status: string;
  simulated: boolean;
  sessionId: string | null;
  paymentIntent: string | null;
  chargeId: string | null;
  stripeInvoiceId: string | null;
  subscriptionId: string | null;
  customerId: string | null;
  ip: string | null;
  paidAt: string | null;
  deliveredAt: string | null;
  deliverySummary: string | null;
  emailVerifiedAt: string | null;
};

function money(cents: number, currency: string) {
  return (cents / 100).toLocaleString(undefined, {
    style: "currency",
    currency: (currency || "usd").toUpperCase(),
  });
}

export function PaymentsPanel() {
  const [rows, setRows] = useState<Sale[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [productKey, setProductKey] = useState("sat-pro");
  const [productName, setProductName] = useState("SAT Pro");
  const [amount, setAmount] = useState("450");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastSim, setLastSim] = useState<{
    sessionId: string;
    authCode?: string | null;
    activateUrl?: string;
    invoiceNumber?: string;
  } | null>(null);

  const load = useCallback(async (query: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/payment-links?sales=1&q=${encodeURIComponent(query)}`,
        { credentials: "include" },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to load");
      setRows(data.sales || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load("");
  }, [load]);

  async function downloadEvidence(id: string, invoice: string) {
    const res = await fetch(`/api/admin/payment-links?evidence=${encodeURIComponent(id)}`, {
      credentials: "include",
    });
    if (!res.ok) {
      toast.error("Could not download the record");
      return;
    }
    const html = await res.text();
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${invoice}-evidence.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function simulate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/payment-links", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "simulate-sale",
          productKey,
          productName,
          amountCents: Math.round(Number(amount) * 100) || 0,
          email,
          deliver: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Simulator failed");
      setLastSim({
        sessionId: data.sessionId,
        authCode: data.authCode || null,
        activateUrl: data.activateUrl,
        invoiceNumber: data.invoiceNumber,
      });
      toast.success(
        data.authCode
          ? "Test purchase recorded + active auth code issued"
          : "Test purchase recorded",
      );
      await load(q);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Simulator failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-fg">Payments</h2>
          <p className="max-w-2xl text-sm text-fg-muted">
            Search by invoice, email, IP, or any Stripe id. Each row is the terms
            acceptance, payment, and delivery record. Download it if a bank asks.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load(q)}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void load(q); }}>
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search email, BN- invoice, pi_, cs_, ch_, IP"
        />
        <Button type="submit">Search</Button>
      </form>

      <form onSubmit={simulate} className="grid gap-2 rounded-2xl border border-dashed border-border p-3 sm:grid-cols-5">
        <Input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Product name" />
        <Input value={productKey} onChange={(e) => setProductKey(e.target.value)} placeholder="product key" className="font-mono text-xs" />
        <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="USD" />
        <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="customer email" />
        <Button type="submit" variant="outline" disabled={busy}>
          {busy ? "Recording…" : "Simulate payment"}
        </Button>
      </form>
      <p className="text-[11px] text-muted">
        Simulator writes a test purchase + invoice record + active auth code (not a live Stripe charge).
      </p>

      {lastSim ? (
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardContent className="space-y-2 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-emerald-900">
                Simulated payment ready{lastSim.invoiceNumber ? ` · ${lastSim.invoiceNumber}` : ""}
              </p>
              {lastSim.activateUrl ? (
                <a
                  href={lastSim.activateUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                >
                  Open /activate
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>
            {lastSim.authCode ? (
              <div className="flex flex-wrap items-center gap-2">
                <code className="break-all rounded-lg bg-white px-2.5 py-1.5 font-mono text-[11px] text-fg">
                  {lastSim.authCode}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7"
                  onClick={() => {
                    void navigator.clipboard.writeText(lastSim.authCode!);
                    toast.success("Copied auth code");
                  }}
                >
                  <Copy className="h-3 w-3" />
                  Copy
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {loading ? <p className="text-sm text-muted">Loading…</p> : null}
      {!loading && rows.length === 0 ? (
        <p className="text-sm text-muted">No acceptances yet. A purchase appears after the buyer accepts the terms.</p>
      ) : null}

      <div className="space-y-3">
        {rows.map((row) => (
          <Card key={row.id}>
            <CardContent className="space-y-2 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-fg">{row.productName}</p>
                  <p className="text-xs text-muted">{row.invoiceNumber} · {row.productKey}</p>
                </div>
                <div className="text-right">
                  <p className="font-display text-lg font-bold">{money(row.amountCents, row.currency)}</p>
                  <div className="mt-1 flex justify-end gap-1">
                    <Badge variant="outline">{row.status}</Badge>
                    {row.simulated ? <Badge variant="outline">test</Badge> : null}
                  </div>
                </div>
              </div>
              <dl className="grid gap-1 text-xs text-fg-muted sm:grid-cols-2">
                <div>Email · {row.customerEmail || "—"}</div>
                <div>IP · {row.ip || "—"}</div>
                <div>Accepted · {new Date(row.acceptedAt).toLocaleString()}</div>
                <div>Paid · {row.paidAt ? new Date(row.paidAt).toLocaleString() : "—"}</div>
                <div>Delivered · {row.deliveredAt ? new Date(row.deliveredAt).toLocaleString() : "—"}</div>
                <div>Invoice emailed · {row.emailVerifiedAt ? new Date(row.emailVerifiedAt).toLocaleString() : "—"}</div>
                <div className="truncate">Txn · {row.paymentIntent || "—"}</div>
                <div className="truncate">Charge · {row.chargeId || "—"}</div>
                <div className="truncate">Session · {row.sessionId || "—"}</div>
                <div className="truncate">Customer · {row.customerId || "—"}</div>
              </dl>
              {row.deliverySummary ? (
                <p className="text-xs text-fg">{row.deliverySummary}</p>
              ) : null}
              <Button type="button" size="sm" variant="outline" onClick={() => void downloadEvidence(row.id, row.invoiceNumber)}>
                <Download className="h-3.5 w-3.5" />
                Download evidence
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
