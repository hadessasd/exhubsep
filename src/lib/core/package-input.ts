/** Validation for admin package edits. Pure; unit-tested. */
const TIERS = ["standard", "pro", "premium"] as const;
type Tier = (typeof TIERS)[number];
function isTier(v: unknown): v is Tier {
  return typeof v === "string" && (TIERS as readonly string[]).includes(v);
}

const STRIPE_LINK = /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+\/?$/;

export type PackagePatch = {
  tier: Tier;
  name: string;
  shortName: string;
  priceCents: number;
  tagline: string;
  description: string;
  bestFor: string;
  features: string[];
  highlighted: boolean;
  stripePaymentLink: string;
};

export function isStripePaymentLink(v: unknown): v is string {
  return typeof v === "string" && STRIPE_LINK.test(v.trim());
}

function clip(s: unknown, max: number): string {
  if (typeof s !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}

export type PackageValidation =
  | { ok: true; value: PackagePatch }
  | { ok: false; error: string };

/**
 * `otherPrices` is the current price of every *other* tier, used to reject
 * collisions (two packages at the same amount would make webhook mapping
 * ambiguous).
 */
export function validatePackagePatch(input: unknown, otherPrices: PriceCents): PackageValidation {
  const o = (input ?? {}) as Record<string, unknown>;
  if (!isTier(o.tier)) return { ok: false, error: "Unknown package" };
  const name = clip(o.name, 80);
  const shortName = clip(o.shortName, 32);
  if (!name) return { ok: false, error: "Enter a package name" };
  if (!shortName) return { ok: false, error: "Enter a short name" };
  const priceCents = typeof o.priceCents === "number" ? o.priceCents : Number(o.priceCents);
  if (!Number.isInteger(priceCents) || priceCents < 100 || priceCents > 100_000_000) {
    return { ok: false, error: "Price must be between $1 and $1,000,000" };
  }
  for (const t of TIERS) {
    if (t !== o.tier && otherPrices[t] === priceCents) {
      return {
        ok: false,
        error: `That price is already used by ${t}. Each package needs a unique price so payments can be matched.`,
      };
    }
  }
  const stripePaymentLink = typeof o.stripePaymentLink === "string" ? o.stripePaymentLink.trim() : "";
  if (!isStripePaymentLink(stripePaymentLink)) {
    return { ok: false, error: "Enter a Stripe Payment Link starting with https://buy.stripe.com/" };
  }
  const featuresIn = Array.isArray(o.features) ? o.features : [];
  if (featuresIn.length > 30) return { ok: false, error: "Too many features (max 30)" };
  const features = featuresIn
    .map((f) => clip(f, 200))
    .filter(Boolean);
  if (!features.length) return { ok: false, error: "Add at least one feature" };
  return {
    ok: true,
    value: {
      tier: o.tier,
      name,
      shortName,
      priceCents,
      tagline: clip(o.tagline, 160),
      description: clip(o.description, 2000),
      bestFor: clip(o.bestFor, 160),
      features,
      highlighted: o.highlighted === true,
      stripePaymentLink,
    },
  };
}

export type PriceCents = Partial<Record<Tier, number>>;
