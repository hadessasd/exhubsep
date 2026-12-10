import { useState } from "react";
import { TERMS_PARAGRAPHS, TERMS_TITLE, TERMS_VERSION } from "@/lib/terms";
import type { Product } from "@/lib/data/catalog";
import { toast } from "sonner";

export function TermsGate({
  product,
  agreementId,
  onAccepted,
}: {
  product: Product;
  agreementId: string | null;
  onAccepted: (saleId: string) => void;
}) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  async function accept() {
    if (!checked) {
      toast.error("Read the terms and tick the box first");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/payment-links/agree", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          accepted: true,
          productKey: product.id,
          productName: product.name,
          amountCents: Math.round(product.priceUsd * 100),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not record acceptance");
      onAccepted(data.saleId);
      toast.success("Terms accepted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record acceptance");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-bg-soft/50 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Bluenest</p>
      <h3 className="mt-1 font-display text-base font-bold text-fg">{TERMS_TITLE}</h3>
      <p className="text-[11px] text-muted">Version {TERMS_VERSION}. Required before payment.</p>
      <div className="mt-3 max-h-40 space-y-2 overflow-y-auto rounded-xl border border-border bg-surface p-3 text-xs leading-relaxed text-fg-muted">
        {TERMS_PARAGRAPHS.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      {agreementId ? (
        <p className="mt-3 text-xs font-semibold text-success">
          Accepted. Your agreement is saved with the date and time.
        </p>
      ) : (
        <>
          <label className="mt-3 flex items-start gap-2 text-sm text-fg">
            <input
              type="checkbox"
              className="mt-1"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span>
              I agree that this is a digital product, that delivery is electronic, and that any
              refund request goes through the seller before a bank.
            </span>
          </label>
          <button
            type="button"
            disabled={busy || !checked}
            onClick={() => void accept()}
            className="mt-3 w-full rounded-xl bg-fg px-4 py-2.5 text-sm font-semibold text-surface disabled:opacity-50"
          >
            {busy ? "Saving acceptance…" : "Accept and continue"}
          </button>
        </>
      )}
    </section>
  );
}
