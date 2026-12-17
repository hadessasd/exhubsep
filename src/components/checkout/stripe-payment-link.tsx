import { useEffect, useState } from "react";
import { ExternalLink, CreditCard, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StripeBuyButton } from "@/components/checkout/stripe-buy-button";
import {
  encodeStripeClientRef,
  withStripeClientReference,
  stripePaymentLinkForTier,
} from "@/lib/data/stripe";
import { PROCTOR_WEEKLY_ID, type Product } from "@/lib/data/catalog";
import { toast } from "sonner";

/**
 * Stripe checkout:
 * 1. Preferred: server-created Stripe Checkout Session (/api/payment-links/create-checkout).
 *    Guarantees:
 *    - automatic redirect to `/activate?session_id={CHECKOUT_SESSION_ID}` after payment
 *    - exact one-time or recurring subscription interval + metadata on checkout & subscription
 *    - instant auth-key whitelisting + Google Drive product delivery + verified receipt
 * 2. Automatic fallback: configured Stripe Payment Link (with `client_reference_id` +
 *    `prefilled_email`) or Buy Button if `STRIPE_SECRET_KEY` is not set on the server.
 */
export function StripePaymentCheckout({
  product,
  agreementId,
  customerEmail,
  totalPriceUsd,
  addonIds,
  serviceSummary,
}: {
  product: Product;
  agreementId?: string | null;
  customerEmail?: string | null;
  totalPriceUsd?: number;
  addonIds?: string[];
  serviceSummary?: string;
}) {
  const [checkoutUrl, setCheckoutUrl] = useState<string>("");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [dynamicCheckoutReady, setDynamicCheckoutReady] = useState<boolean>(true);
  const [source, setSource] = useState<string>("");
  const [billingMode, setBillingMode] = useState<string>(
    product.id === PROCTOR_WEEKLY_ID ? "recurring" : "one_time",
  );
  const [billingInterval, setBillingInterval] = useState<string>(
    product.id === PROCTOR_WEEKLY_ID ? "week" : "month",
  );
  const [creating, setCreating] = useState(false);
  const [useBuyButtonFallback, setUseBuyButtonFallback] = useState(false);

  const effectivePriceUsd =
    typeof totalPriceUsd === "number" && totalPriceUsd > 0
      ? totalPriceUsd
      : product.priceUsd;
  const hasPaidAddons =
    Math.round(effectivePriceUsd * 100) !== Math.round(product.priceUsd * 100);
  const isServiceOrder =
    product.id === "internship" || product.id === "research";

  useEffect(() => {
    setUseBuyButtonFallback(false);
  }, [effectivePriceUsd, product.id]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(
          `/api/payment-links/${encodeURIComponent(product.slug)}`,
          { credentials: "include" },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            checkoutUrl?: string;
            url?: string;
            configured?: boolean;
            dynamicCheckoutReady?: boolean;
            source?: string;
            billingMode?: string;
            billingInterval?: string;
          };
          if (cancelled) return;
          setCheckoutUrl(data.checkoutUrl || data.url || "");
          setConfigured(Boolean(data.configured));
          setDynamicCheckoutReady(data.dynamicCheckoutReady !== false);
          setSource(data.source || "");
          setBillingMode(
            data.billingMode ||
              (product.id === PROCTOR_WEEKLY_ID ? "recurring" : "one_time"),
          );
          setBillingInterval(
            data.billingInterval ||
              (product.id === PROCTOR_WEEKLY_ID ? "week" : "month"),
          );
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
      setDynamicCheckoutReady(false);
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
  const finalCheckoutUrl = checkoutUrl
    ? withStripeClientReference(
        checkoutUrl,
        product.id,
        agreementId,
        customerEmail,
      )
    : "";

  const isRecurring = billingMode === "recurring";
  const billingSuffix = isRecurring
    ? billingInterval === "year"
      ? " / year"
      : billingInterval === "week"
        ? " / week"
        : " / month"
    : "";

  async function launchDynamicCheckout() {
    if (!agreementId) {
      toast.error("Fill in your details & accept the Terms of Service above first");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/payment-links/create-checkout", {
        method: "POST",
        credentials: "include",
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
      if (data.fallback) {
        if (finalCheckoutUrl && !hasPaidAddons) {
          window.location.href = finalCheckoutUrl;
          return;
        }
        if (!hasPaidAddons && product.stripeBuyButtonId) {
          setUseBuyButtonFallback(true);
          return;
        }
        throw new Error(
          "Stripe API checkout requires STRIPE_SECRET_KEY on the server — you can pay right away via Crypto or G2A below.",
        );
      }
      throw new Error(data.error || "Could not start Stripe Checkout session");
    } catch (err) {
      // If a configured Payment Link exists and no custom paid add-ons are selected, allow seamless fallback
      if (finalCheckoutUrl && !hasPaidAddons) {
        toast.message("Opening Stripe Payment Link…");
        window.location.href = finalCheckoutUrl;
        return;
      }
      toast.error(
        err instanceof Error
          ? err.message
          : "Stripe checkout unavailable — try Crypto or G2A below",
      );
    } finally {
      setCreating(false);
    }
  }

  if (useBuyButtonFallback && product.stripeBuyButtonId && agreementId) {
    return (
      <div className="space-y-3 rounded-2xl border border-primary/25 bg-primary-soft/40 p-4">
        <p className="text-sm text-fg-muted">
          Complete your <strong>${effectivePriceUsd.toLocaleString()}</strong> Stripe checkout below:
        </p>
        <StripeBuyButton
          buyButtonId={product.stripeBuyButtonId}
          clientReferenceId={clientRef}
        />
      </div>
    );
  }

  if (dynamicCheckoutReady || hasPaidAddons || isServiceOrder || !finalCheckoutUrl) {
    return (
      <div className="space-y-3 rounded-2xl border border-primary/25 bg-primary-soft/40 p-4">
        <p className="text-sm text-fg-muted">
          Pay{" "}
          <strong>
            ${effectivePriceUsd.toLocaleString()}
            {billingSuffix}
          </strong>{" "}
          securely with Stripe.
          {isServiceOrder ? (
            <>
              {" "}
              After payment completes, your <strong>verified receipt</strong> and{" "}
              <strong>live order tracking link</strong> unlock immediately on{" "}
              <strong>/activate</strong>.
            </>
          ) : (
            <>
              {" "}
              After payment completes, you redirect automatically to{" "}
              <strong>/activate</strong> with your{" "}
              <strong>whitelisted auth code</strong>,{" "}
              <strong>Google Drive download link</strong>, and{" "}
              <strong>verified receipt</strong>.
            </>
          )}
        </p>
        {isRecurring ? (
          <p className="flex items-center gap-1.5 rounded-xl border border-primary/20 bg-surface/80 px-3 py-2 text-xs text-fg-muted">
            <RefreshCw className="h-3.5 w-3.5 shrink-0 text-primary" />
            Recurring {billingInterval}ly subscription — auto-whitelisted while active. Cancel anytime in{" "}
            <strong className="text-fg">Account Settings</strong>.
          </p>
        ) : null}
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
            : `Pay $${effectivePriceUsd.toLocaleString()}${billingSuffix} with Stripe`}
          <ExternalLink className="h-4 w-4" />
        </Button>
        {!agreementId ? (
          <p className="text-xs text-fg-muted">
            Fill in your details &amp; accept the Terms of Service above to unlock payment.
          </p>
        ) : null}
        <p className="text-[11px] text-muted">
          Stripe Checkout · {product.id}
          {isRecurring ? ` · recurring (${billingInterval})` : " · one-time"}
          {addonIds?.length ? ` · ${addonIds.length} add-on(s)` : ""}
        </p>
      </div>
    );
  }

  if (finalCheckoutUrl) {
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
              Pay securely with Stripe. After payment you&apos;ll receive your{" "}
              <strong>whitelisted auth code</strong>,{" "}
              <strong>Google Drive download link</strong>, and{" "}
              <strong>verified receipt</strong> on <strong>/activate</strong> and{" "}
              <strong>My Dashboard</strong>.
            </>
          )}
        </p>
        <a
          href={agreementId ? finalCheckoutUrl : undefined}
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
          {isRecurring ? ` · recurring (${billingInterval})` : ""}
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
      <p className="font-semibold text-fg">Stripe checkout not configured</p>
      <p className="mt-1 text-xs">
        Admin can configure <code>STRIPE_SECRET_KEY</code> or paste a buy.stripe.com link for{" "}
        <code>{product.id}</code> in Admin → Delivery → Payment Links.
      </p>
    </div>
  );
}
