import { useEffect, useState } from "react";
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
  emailVerifiedAt: string | null;
};

export function InvoiceDesk({ sessionId }: { sessionId: string }) {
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
      if (!cancelled) setSale(data.sale || null);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (!sale) return null;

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
      toast.success("Code sent. Check your email.");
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
      if (!res.ok) throw new Error(data?.error || "Could not send invoice");
      setStep("sent");
      toast.success("Invoice emailed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send invoice");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-border bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Bluenest</p>
      <h2 className="font-display text-lg font-bold text-fg">Invoice {sale.invoiceNumber}</h2>
      <p className="mt-1 text-xs text-fg-muted">
        Terms accepted {new Date(sale.acceptedAt).toLocaleString()}
        {sale.deliveredAt ? ` · delivered ${new Date(sale.deliveredAt).toLocaleString()}` : ""}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={`/api/payment-links/invoice?sale=${encodeURIComponent(sale.id)}`} target="_blank" rel="noreferrer">
          <Button type="button" size="sm">Print invoice</Button>
        </a>
      </div>
      <div className="mt-4 space-y-2 border-t border-border pt-3">
        <p className="text-xs text-fg-muted">
          Email the invoice only. We send a code first. Enter it to receive the invoice.
        </p>
        {step === "sent" ? (
          <p className="text-sm font-semibold text-success">Invoice sent to {email}.</p>
        ) : (
          <>
            <Input
              type="email"
              placeholder="you@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={step === "code"}
            />
            {step === "code" ? (
              <Input
                inputMode="numeric"
                placeholder="6-digit code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || !email}
              onClick={() => void (step === "code" ? confirm() : sendCode())}
            >
              {busy ? "Sending…" : step === "code" ? "Confirm and email invoice" : "Email me a code"}
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
