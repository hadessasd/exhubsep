/**
 * Pure payment helpers (no imports) — unit-tested by scripts/core.test.mjs.
 *
 * Security rule: the PAID AMOUNT decides the tier, never the client-supplied
 * `client_reference_id`. The reference id only carries which account to link.
 * Amounts are matched against the admin-configured list prices (defaults below).
 */
export const TIERS = ["standard", "pro", "premium"] as const;
export type Tier = (typeof TIERS)[number];

/** Built-in defaults; live prices come from `package_catalog` and are passed in. */
export const TIER_PRICE_CENTS: Record<Tier, number> = {
  standard: 19000,
  pro: 45000,
  premium: 89000,
};

export type PriceMap = Partial<Record<Tier, number>> | Record<Tier, number>;

export function isTier(v: unknown): v is Tier {
  return typeof v === "string" && (TIERS as readonly string[]).includes(v);
}

/**
 * Exact list-price match (pre-discount subtotal), USD only.
 * If `prices` is given (from the admin catalog), those amounts are used;
 * otherwise the built-in defaults. Ambiguous amounts (two tiers sharing a
 * price) return null so the order goes to needs_review.
 */
export function tierFromAmount(
  cents: number | null | undefined,
  currency: string | null | undefined,
  prices?: PriceMap,
): Tier | null {
  if (typeof cents !== "number" || !Number.isFinite(cents)) return null;
  if ((currency || "usd").toLowerCase() !== "usd") return null;
  const map: Record<Tier, number> = { ...TIER_PRICE_CENTS, ...(prices ?? {}) };
  const matches = TIERS.filter((t) => map[t] === cents);
  return matches.length === 1 ? matches[0] : null;
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,120}$/;

/** `sat-pro` or `sat-pro__<userId>` (Stripe allows [A-Za-z0-9_-], ≤200 chars). */
export function buildClientReferenceId(tier: Tier, userId?: string | null): string {
  const base = `sat-${tier}`;
  if (userId && SAFE_ID.test(userId)) return `${base}__${userId}`;
  return base;
}

export function parseClientReferenceId(
  ref: string | null | undefined,
): { tier: Tier | null; userId: string | null } {
  if (!ref || typeof ref !== "string" || ref.length > 200) {
    return { tier: null, userId: null };
  }
  const [head, user] = ref.split("__", 2);
  const m = /^sat-(standard|pro|premium)$/.exec(head ?? "");
  const tier = m && isTier(m[1]) ? m[1] : null;
  const userId = user && SAFE_ID.test(user) ? user : null;
  return { tier, userId };
}

export type CheckoutResolution = {
  tier: Tier | null;
  status: "paid" | "needs_review" | "pending";
  note: string | null;
};

/**
 * Decide tier + order status for a completed Checkout Session.
 * - `payment_status !== "paid"` → pending (async payment methods).
 * - Tier comes from `amount_subtotal` matched to the (admin-set) list prices.
 * - Anything that does not match a list price → needs_review (admin decides).
 */
export function resolveCheckout(
  input: {
    paymentStatus: string | null | undefined;
    amountSubtotal: number | null | undefined;
    amountTotal: number | null | undefined;
    currency: string | null | undefined;
    clientReferenceId: string | null | undefined;
  },
  prices?: PriceMap,
): CheckoutResolution {
  const ref = parseClientReferenceId(input.clientReferenceId);
  const amount =
    typeof input.amountSubtotal === "number" ? input.amountSubtotal : input.amountTotal;
  const tier = tierFromAmount(amount, input.currency, prices);
  const paid = input.paymentStatus === "paid" || input.paymentStatus === "no_payment_required";
  if (!paid) return { tier, status: "pending", note: null };
  if (!tier) {
    return {
      tier: null,
      status: "needs_review",
      note: `Amount ${amount ?? "?"} ${input.currency ?? ""} does not match a package price`,
    };
  }
  const note =
    ref.tier && ref.tier !== tier
      ? `Reference said ${ref.tier} but ${tier} price was paid — used ${tier}`
      : null;
  return { tier, status: "paid", note };
}

/** Stripe Checkout Session id shape (cs_live_… / cs_test_…). */
export function isCheckoutSessionId(v: unknown): v is string {
  return typeof v === "string" && /^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(v);
}

export function formatUsd(cents: number): string {
  if (!Number.isFinite(cents)) return "$0";
  const n = cents / 100;
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}
