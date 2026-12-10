import { useEffect, useState } from "react";
import { ExternalLink, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StripeBuyButton } from "@/components/checkout/stripe-buy-button";
import {
  withStripeClientReference,
  stripePaymentLinkForTier,
} from "@/lib/data/stripe";
import type { Product } from "@/lib/data/catalog";

/**
 * Preferred checkout: Stripe Payment Link (buy.stripe.com).
 * Falls back to Buy Button when a link is not configured.
 */
export function StripePaymentCheckout({
  product,
  agreementId,
}: {
  product: Product;
  agreementId?: string | null;
}) {
  const [checkoutUrl, setCheckoutUrl] = useState<string>("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [source, setSource] = useState<string>("");
  const [billingMode, setBillingMode] = useState<string>("one_time");
  const [billingInterval, setBillingInterval] = useState<string>("month");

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

  if (checkoutUrl) {
    return (
      <div className="space-y-3 rounded-2xl border border-primary/25 bg-primary-soft/40 p-4">
        <p className="text-sm text-fg-muted">
          Pay securely with Stripe. After payment you&apos;ll land on{" "}
          <strong>/activate</strong> to receive your <strong>auth code</strong>{" "}
          and <strong>app download</strong>.
        </p>
        <a
          href={agreementId ? checkoutUrl : undefined}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (!agreementId) {
              e.preventDefault();
              return;
            }
            try {
              const u = new URL(checkoutUrl);
              u.searchParams.set("client_reference_id", `${product.id}~${agreementId}`);
              e.currentTarget.href = u.toString();
            } catch {
              /* keep original */
            }
          }}
        >
          <Button type="button" className="w-full" size="lg" disabled={!agreementId}>
            <CreditCard className="h-4 w-4" />
            Pay ${product.priceUsd}
            {billingMode === "recurring"
              ? billingInterval === "year"
                ? " / year"
                : billingInterval === "week"
                  ? " / week"
                  : " / month"
              : ""}{" "}
            with Stripe
            <ExternalLink className="h-4 w-4" />
          </Button>
        </a>
        {!agreementId ? (
          <p className="text-xs text-fg-muted">Accept the terms above to unlock payment.</p>
        ) : null}
        <p className="text-[11px] text-muted">
          Payment Link · {product.id}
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
          <p className="text-sm text-fg-muted">Accept the terms above before the card form unlocks.</p>
        ) : (
          <StripeBuyButton
            buyButtonId={product.stripeBuyButtonId}
            clientReferenceId={`${product.id}~${agreementId}`}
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
