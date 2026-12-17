import { useEffect, useState } from "react";
import { CheckCircle2, FileText, Lock, Mail, Printer, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

type Sale = {
  id: string;
  invoiceNumber: string;
  acceptedAt: string;
  paidAt: string | null;
  deliveredAt: string | null;
  status: string;
  paid?: boolean;
  productName?: string;
  amountCents?: number;
  currency?: string;
  customerName?: string | null;
  customerEmail?: string | null;
  addons?: Array<{ id: string; label: string; priceUsd: number }>;
  trackingToken?: string | null;
  proofSha256?: string | null;
  emailVerifiedAt: string | null;
};

export function InvoiceDesk({
  sessionId,
  refreshKey = 0,
}: {
  sessionId: string;
  refreshKey?: number;
}) {
  const [sale, setSale] = useState<Sale | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code" | "sent">("email");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await fetch(
        `/api/payment-links/sale?session_id=${encodeURIComponent(sessionId)}`,
      );
      if (!res.ok) return;
      const data = await res.json();
      if (!cancelled) {
        const s = data.sale || null;
        setSale(s);
        if (s?.customerEmail) setEmail(s.customerEmail);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionId, refreshKey]);

  if (!sale) return null;

  const isPaid =
    sale.paid === true ||
    Boolean(sale.paidAt) ||
    sale.status === "paid" ||
    sale.status === "delivered";

  if (!isPaid) {
    return (
      <section className="mt-6 rounded-2xl border border-border bg-bg-soft/60 p-4">
        <div className="flex items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          <div>
            <p className="text-sm font-semibold text-fg">Receipt locked until payment completes</p>
            <p className="mt-0.5 text-xs text-fg-muted">
              Official receipts can only be generated after your purchase payment is verified.
            </p>
          </div>
        </div>
      </section>
    );
  }

  async function sendCode() {
    setBusy(true);
    try {
      const res = await fetch("/api/payment-links/invoice-otp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ saleId: sale!.id, email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not send code");
      setStep("code");
      toast.success("Verification code sent — check your inbox.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send code");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    setBusy(true);
    try {
      const res = await fetch("/api/payment-links/invoice-otp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ saleId: sale!.id, email, code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not send receipt");
      setStep("sent");
      toast.success("Official receipt emailed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send receipt");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-emerald-200 bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            <ShieldCheck className="h-3.5 w-3.5" />
            Bluenest · Verified Purchase Receipt
          </p>
          <h2 className="mt-0.5 font-display text-lg font-bold text-fg">
            Receipt {sale.invoiceNumber}
          </h2>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Paid
        </span>
      </div>

      <p className="mt-1.5 text-xs text-fg-muted">
        {sale.productName ? `${sale.productName} · ` : ""}
        Paid {sale.paidAt ? new Date(sale.paidAt).toLocaleString() : "verified"}
        {sale.deliveredAt ? ` · Delivered ${new Date(sale.deliveredAt).toLocaleString()}` : ""}
      </p>

      {sale.addons && sale.addons.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {sale.addons.map((a) => (
            <span
              key={a.id || a.label}
              className="rounded-full border border-border bg-bg-soft px-2.5 py-0.5 text-[11px] font-medium text-fg"
            >
              + {a.label} (${a.priceUsd})
            </span>
          ))}
        </div>
      ) : null}

      {sale.proofSha256 ? (
        <p className="mt-2 truncate font-mono text-[10px] text-muted">
          Proof SHA-256: {sale.proofSha256}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={`/api/payment-links/invoice?sale=${encodeURIComponent(sale.id)}`}
          target="_blank"
          rel="noreferrer"
        >
          <Button type="button" size="sm">
            <Printer className="h-3.5 w-3.5" />
            Generate / Print Receipt
          </Button>
        </a>
        {sale.trackingToken ? (
          <a href={`/progress/${encodeURIComponent(sale.trackingToken)}`}>
            <Button type="button" size="sm" variant="outline">
              <FileText className="h-3.5 w-3.5" />
              Open Live Tracking
            </Button>
          </a>
        ) : null}
      </div>

      <div className="mt-4 space-y-2 border-t border-border pt-3">
        <p className="flex items-center gap-1.5 text-xs text-fg-muted">
          <Mail className="h-3.5 w-3.5 text-primary" />
          Email a verified copy of this receipt (6-digit code confirmation).
        </p>
        {step === "sent" ? (
          <p className="text-sm font-semibold text-success">Receipt sent to {email}.</p>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              type="email"
              placeholder="you@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={step === "code"}
              className="sm:flex-1"
            />
            {step === "code" ? (
              <Input
                inputMode="numeric"
                placeholder="6-digit code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="sm:w-36"
              />
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || !email}
              onClick={() => void (step === "code" ? confirm() : sendCode())}
            >
              {busy ? "Sending…" : step === "code" ? "Verify & email receipt" : "Email code"}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
