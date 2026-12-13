import { useEffect, useState } from "react";
import { ExternalLink, CreditCard, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StripeBuyButton } from "@/components/checkout/stripe-buy-button";
import {
  encodeStripeClientRef,
  withStripeClientReference,
  stripePaymentLinkForTier,
} from "@/lib/data/stripe";
import type { Product } from "@/lib/data/catalog";
import { toast } from "sonner";

/**
 * Preferred checkout:
 * - Dynamic Stripe Checkout Session (/api/payment-links/create-checkout) when custom add-ons change the total
 * - Configured Stripe Payment Link (buy.stripe.com) for standard & recurring weekly proctor products
 * - Falls back to Buy Button when a link is not configured.
 */
export function StripePaymentCheckout({
  product,
  agreementId,
  totalPriceUsd,
  addonIds,
  serviceSummary,
}: {
  product: Product;
  agreementId?: string | null;
  totalPriceUsd?: number;
  addonIds?: string[];
  serviceSummary?: string;
}) {
  const [checkoutUrl, setCheckoutUrl] = useState<string>("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [source, setSource] = useState<string>("");
  const [billingMode, setBillingMode] = useState<string>("one_time");
  const [billingInterval, setBillingInterval] = useState<string>("month");
  const [creating, setCreating] = useState(false);

  const effectivePriceUsd =
    typeof totalPriceUsd === "number" && totalPriceUsd > 0
      ? totalPriceUsd
      : product.priceUsd;
  const hasCustomAddons =
    Boolean(addonIds && addonIds.length > 0) ||
    Math.round(effectivePriceUsd * 100) !== Math.round(product.priceUsd * 100);
  const isServiceOrder =
    product.id === "internship" || product.id === "research";

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/payment-links/${encodeURIComponent(product.slug)}`);
        if (res.ok) {
          const data = (await res.json()) as {
            checkoutUrl?: string;
            url?: string;
            configured?: boolean;
            source?: string;
            billingMode?: string;
            billingInterval?: string;
          };
          if (cancelled) return;
          setCheckoutUrl(data.checkoutUrl || data.url || "");
          setConfigured(Boolean(data.configured));
          setSource(data.source || "");
          setBillingMode(data.billingMode || "one_time");
          setBillingInterval(data.billingInterval || "month");
          return;
        }
      } catch {
        /* fall through to catalog defaults */
      }
      if (cancelled) return;
      const tierLink =
        product.stripePaymentLinkUrl?.trim() ||
        (product.tier ? stripePaymentLinkForTier(product.tier) : undefined) ||
        "";
      setCheckoutUrl(
        tierLink ? withStripeClientReference(tierLink, product.id) : "",
      );
      setConfigured(Boolean(tierLink));
      setSource(tierLink ? "catalog" : "empty");
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [product.id, product.slug, product.stripePaymentLinkUrl, product.tier]);

  if (configured === null) {
    return (
      <p className="text-sm text-fg-muted">Loading Stripe checkout…</p>
    );
  }

  const clientRef = encodeStripeClientRef(product.id, agreementId);
  const finalCheckoutUrl =
    checkoutUrl && agreementId
      ? withStripeClientReference(checkoutUrl, product.id, agreementId)
      : checkoutUrl;

  const billingSuffix =
    billingMode === "recurring"
      ? billingInterval === "year"
        ? " / year"
        : billingInterval === "week"
          ? " / week"
          : " / month"
      : "";

  async function launchDynamicCheckout() {
    if (!agreementId) {
      toast.error("Accept the Terms of Service above first");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/payment-links/create-checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productKey: product.id,
          saleId: agreementId,
          addonIds: addonIds || [],
          serviceSummary: serviceSummary || "",
        }),
      });
      const data = (await res.json()) as {
        url?: string;
        fallback?: boolean;
        error?: string;
      };
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      if (data.fallback && finalCheckoutUrl) {
        window.open(finalCheckoutUrl, "_blank", "noopener,noreferrer");
        return;
      }
      throw new Error(data.error || "Could not start Stripe Checkout session");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Stripe dynamic checkout unavailable — try Crypto or G2A below",
      );
    } finally {
      setCreating(false);
    }
  }

  if (hasCustomAddons || (isServiceOrder && !checkoutUrl)) {
    return (
      <div className="space-y-3 rounded-2xl border border-primary/25 bg-primary-soft/40 p-4">
        <p className="text-sm text-fg-muted">
          Pay <strong>${effectivePriceUsd.toLocaleString()}</strong> securely with Stripe.
          After payment completes, your <strong>verified receipt</strong> and{" "}
          <strong>live order tracking link</strong> unlock immediately on{" "}
          <strong>/activate</strong>.
        </p>
        <Button
          type="button"
          className="w-full"
          size="lg"
          disabled={!agreementId || creating}
          onClick={() => void launchDynamicCheckout()}
        >
          {creating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CreditCard className="h-4 w-4" />
          )}
          {creating
            ? "Opening Stripe Checkout…"
            : `Pay $${effectivePriceUsd.toLocaleString()} with Stripe`}
          <ExternalLink className="h-4 w-4" />
        </Button>
        {!agreementId ? (
          <p className="text-xs text-fg-muted">
            Fill in your details &amp; accept the Terms of Service above to unlock payment.
          </p>
        ) : null}
        <p className="text-[11px] text-muted">
          Dynamic Stripe Checkout · {product.id}
          {addonIds?.length ? ` · ${addonIds.length} add-on(s)` : ""}
        </p>
      </div>
    );
  }

  if (checkoutUrl) {
    return (
      <div className="space-y-3 rounded-2xl border border-primary/25 bg-primary-soft/40 p-4">
        <p className="text-sm text-fg-muted">
          {isServiceOrder ? (
            <>
              Pay securely with Stripe. After payment you&apos;ll land on{" "}
              <strong>/activate</strong> to claim your{" "}
              <strong>live tracking portal</strong> and{" "}
              <strong>verified receipt</strong>.
            </>
          ) : (
            <>
              Pay securely with Stripe. After payment you&apos;ll land on{" "}
              <strong>/activate</strong> to receive your <strong>auth code</strong>,{" "}
              <strong>HiddenMac download</strong>, and{" "}
              <strong>verified receipt</strong>.
            </>
          )}
        </p>
        <a
          href={agreementId ? finalCheckoutUrl : undefined}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (!agreementId) {
              e.preventDefault();
            }
          }}
        >
          <Button type="button" className="w-full" size="lg" disabled={!agreementId}>
            <CreditCard className="h-4 w-4" />
            Pay ${effectivePriceUsd.toLocaleString()}
            {billingSuffix} with Stripe
            <ExternalLink className="h-4 w-4" />
          </Button>
        </a>
        {!agreementId ? (
          <p className="text-xs text-fg-muted">
            Fill in your details &amp; accept the Terms of Service above to unlock payment.
          </p>
        ) : null}
        <p className="text-[11px] text-muted">
          Payment Link · {product.id}
          {billingMode === "recurring" ? ` · recurring (${billingInterval})` : ""}
          {source ? ` · ${source}` : ""}
        </p>
      </div>
    );
  }

  if (product.stripeBuyButtonId) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-fg-muted">
          Stripe Buy Button checkout for this product.
        </p>
        {!agreementId ? (
          <p className="text-sm text-fg-muted">
            Fill in your details &amp; accept the Terms of Service above to unlock payment.
          </p>
        ) : (
          <StripeBuyButton
            buyButtonId={product.stripeBuyButtonId}
            clientReferenceId={clientRef}
          />
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-dashed border-border bg-bg-soft/60 p-4 text-sm text-fg-muted">
      <p className="font-semibold text-fg">Stripe Payment Link not configured</p>
      <p className="mt-1 text-xs">
        Admin can paste a buy.stripe.com link for <code>{product.id}</code> in
        Admin → Delivery → Payment Links. Crypto / gift card checkout still
        works below.
      </p>
    </div>
  );
}
