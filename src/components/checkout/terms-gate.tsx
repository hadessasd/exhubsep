import { useEffect, useState } from "react";
import { CheckCircle2, FileText, PenTool, ShieldCheck, X } from "lucide-react";
import { getTermsForProduct } from "@/lib/terms";
import type { Product } from "@/lib/data/catalog";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatUsd } from "@/lib/utils";
import { toast } from "sonner";

export type TermsAddonItem = {
  id: string;
  label: string;
  priceUsd: number;
};

export function TermsGate({
  product,
  totalPriceUsd,
  addons,
  serviceSummary,
  paymentMethod,
  agreementId,
  onAccepted,
  onBuyerInfoChange,
}: {
  product: Product;
  totalPriceUsd?: number;
  addons?: TermsAddonItem[];
  serviceSummary?: string;
  paymentMethod?: string;
  agreementId: string | null;
  onAccepted: (saleId: string) => void;
  onBuyerInfoChange?: (info: {
    customerName: string;
    customerEmail: string;
    contactInfo: string;
  }) => void;
}) {
  const termsSpec = getTermsForProduct(product.id);
  const { user } = useCurrentUserState();
  const [checked, setChecked] = useState(false);
  const [tosOpen, setTosOpen] = useState(false);
  const [tosViewedAt, setTosViewedAt] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [digitalSignature, setDigitalSignature] = useState("");
  const [busy, setBusy] = useState(false);

  // Prefill from signed-in account so Stripe Checkout, receipts, and subscription management share the same email
  useEffect(() => {
    if (!user) return;
    if (!customerEmail && user.primaryEmail) {
      setCustomerEmail(user.primaryEmail);
    }
    if (!customerName && user.displayName) {
      setCustomerName(user.displayName);
    }
  }, [user, customerEmail, customerName]);

  const effectivePriceUsd =
    typeof totalPriceUsd === "number" && totalPriceUsd > 0
      ? totalPriceUsd
      : product.priceUsd;

  useEffect(() => {
    onBuyerInfoChange?.({ customerName, customerEmail, contactInfo });
  }, [customerName, customerEmail, contactInfo, onBuyerInfoChange]);

  function openTosModal() {
    setTosOpen(true);
    if (!tosViewedAt) {
      setTosViewedAt(new Date().toISOString());
    }
  }

  async function accept() {
    if (!customerName.trim()) {
      toast.error("Enter your full name to continue");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      toast.error("Enter a valid email address for receipt & delivery");
      return;
    }
    if (digitalSignature.trim().length < 2) {
      toast.error("Type your full name as your digital signature");
      return;
    }
    if (!checked) {
      toast.error("Please accept the Terms of Service first");
      return;
    }
    setBusy(true);
    try {
      const clientTimezone =
        typeof Intl !== "undefined"
          ? Intl.DateTimeFormat().resolvedOptions().timeZone || ""
          : "";
      const clientPlatform =
        typeof navigator !== "undefined" ? navigator.platform || "" : "";
      const clientScreen =
        typeof window !== "undefined" && window.screen
          ? `${window.screen.width}x${window.screen.height}`
          : "";

      const res = await fetch("/api/payment-links/agree", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          accepted: true,
          productKey: product.id,
          productName: product.name,
          amountCents: Math.round(effectivePriceUsd * 100),
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim().toLowerCase(),
          contactInfo: contactInfo.trim() || null,
          clientTimezone,
          clientPlatform,
          clientScreen,
          tosViewedAt,
          digitalSignature: digitalSignature.trim(),
          serviceSummary: serviceSummary?.trim() || undefined,
          addons: addons && addons.length ? addons : undefined,
          paymentMethod: paymentMethod || "stripe",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not record acceptance");
      onAccepted(data.saleId);
      toast.success("Signature & Terms recorded — proceed to payment");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record acceptance");
    } finally {
      setBusy(false);
    }
  }

  const readyToSign =
    Boolean(customerName.trim()) &&
    Boolean(customerEmail.trim()) &&
    digitalSignature.trim().length >= 2 &&
    checked;

  return (
    <section className="rounded-2xl border border-border bg-bg-soft/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
            <ShieldCheck className="h-3.5 w-3.5" />
            Buyer Details, Digital Signature &amp; Terms
          </p>
          <p className="mt-0.5 text-xs text-fg-muted">
            Sign &amp; accept Terms to unlock payment ({formatUsd(effectivePriceUsd)}).
          </p>
        </div>
        <button
          type="button"
          onClick={openTosModal}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-primary transition hover:border-primary/50 hover:bg-primary-soft/50"
        >
          <FileText className="h-3.5 w-3.5" />
          {termsSpec.kind === "service" ? "Service Terms" : "Terms of Service"}
        </button>
      </div>

      {agreementId ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-3 text-xs text-emerald-900">
          <div className="space-y-0.5">
            <p className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              Signed &amp; accepted by {customerName || customerEmail || "buyer"}
            </p>
            {digitalSignature ? (
              <p className="pl-5.5 font-serif text-sm italic text-emerald-800">
                /s/ {digitalSignature}
              </p>
            ) : null}
          </div>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
            Payment Unlocked
          </span>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">Full name *</Label>
              <Input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Jordan Taylor"
                autoComplete="name"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Email for receipt &amp; tracking *</Label>
              <Input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="you@email.com"
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs">Phone / Telegram / Discord (optional)</Label>
              <Input
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="@handle or phone"
              />
            </div>
            <div className="space-y-1">
              <Label className="flex items-center gap-1 text-xs">
                <PenTool className="h-3 w-3 text-primary" />
                Digital Signature (type full name) *
              </Label>
              <Input
                value={digitalSignature}
                onChange={(e) => setDigitalSignature(e.target.value)}
                placeholder="Type your signature"
                required
              />
            </div>
          </div>

          {digitalSignature.trim() ? (
            <div className="flex items-center justify-between rounded-xl border border-dashed border-primary/35 bg-surface px-3.5 py-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
                Signature Preview
              </span>
              <span className="font-serif text-lg italic text-fg">
                {digitalSignature}
              </span>
            </div>
          ) : null}

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-surface/80 p-3 text-xs leading-relaxed text-fg sm:text-sm">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span>
              I accept the{" "}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openTosModal();
                }}
                className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover"
              >
                {termsSpec.kind === "service" ? "Service Terms of Service" : "Terms of Service"}
              </button>{" "}
              (v{termsSpec.version}) and confirm my digital signature above.
            </span>
          </label>

          <button
            type="button"
            disabled={busy || !readyToSign}
            onClick={() => void accept()}
            className="w-full rounded-xl bg-fg px-4 py-2.5 text-sm font-semibold text-surface transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? "Recording signature & acceptance…" : "Sign, Accept Terms & Proceed to Pay"}
          </button>
        </div>
      )}

      {/* Click-to-view Terms of Service Modal — hidden unless customer opens it */}
      {tosOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tos-modal-title"
          onClick={() => setTosOpen(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                  Bluenest · ExamHub
                </p>
                <h4
                  id="tos-modal-title"
                  className="mt-0.5 font-display text-lg font-bold text-fg"
                >
                  {termsSpec.title}
                </h4>
                <p className="text-[11px] text-muted">Version {termsSpec.version}</p>
              </div>
              <button
                type="button"
                aria-label="Close Terms of Service"
                onClick={() => setTosOpen(false)}
                className="rounded-lg p-1.5 text-fg-muted transition hover:bg-bg-soft hover:text-fg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-fg-muted sm:text-sm">
              {termsSpec.paragraphs.map((paragraph, idx) => (
                <p key={idx}>
                  <span className="mr-1.5 font-bold text-fg">{idx + 1}.</span>
                  {paragraph}
                </p>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-bg-soft/60 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setTosOpen(false)}
                className="rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-fg hover:bg-bg-soft"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setChecked(true);
                  setTosOpen(false);
                }}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-fg hover:bg-primary-hover"
              >
                I Read &amp; Agree
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
