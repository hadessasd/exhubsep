/** Admin-editable package catalog. SERVER-ONLY. */
import { getSql } from "@/lib/db";
import { TIERS, type Tier } from "@/lib/core/payments";
import { validatePackagePatch, type PackagePatch } from "@/lib/core/package-input";
import { DEFAULT_PACKAGES, type Package } from "@/lib/data/catalog";
import { STRIPE_PAYMENT_LINKS } from "@/lib/data/stripe";
import { HttpError } from "./http";

export type PublicPackage = Package & { priceCents: number; highlighted: boolean; active: boolean };

export type AdminPackage = PublicPackage & {
  stripePaymentLink: string;
  updatedAt: string | null;
  updatedBy: string | null;
};

function parseFeatures(raw: unknown): string[] {
  try {
    const arr = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(arr) ? arr.map((x) => String(x)).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function fallback(tier: Tier): AdminPackage {
  const p = DEFAULT_PACKAGES.find((x) => x.tier === tier)!;
  return {
    ...p,
    priceCents: p.price * 100,
    highlighted: !!p.highlighted,
    active: true,
    stripePaymentLink: STRIPE_PAYMENT_LINKS[tier],
    updatedAt: null,
    updatedBy: null,
  };
}

function rowToAdmin(r: Record<string, unknown>): AdminPackage {
  const tier = r.tier as Tier;
  const priceCents = Number(r.price_cents);
  return {
    tier,
    slug: `sat-${tier}`,
    name: String(r.name),
    shortName: String(r.short_name),
    price: priceCents / 100,
    priceCents,
    tagline: String(r.tagline ?? ""),
    description: String(r.description ?? ""),
    bestFor: String(r.best_for ?? ""),
    features: parseFeatures(r.features_json),
    highlighted: Boolean(r.highlighted),
    active: r.active !== false && r.active !== "f" && r.active !== 0,
    stripePaymentLink: String(r.stripe_payment_link ?? ""),
    updatedAt: r.updated_at ? new Date(r.updated_at as string).toISOString() : null,
    updatedBy: (r.updated_by as string) ?? null,
  };
}

export function toPublic(p: AdminPackage): PublicPackage {
  const { stripePaymentLink: _l, updatedAt: _a, updatedBy: _b, ...rest } = p;
  void _l; void _a; void _b;
  return rest;
}

async function loadAll(): Promise<AdminPackage[]> {
  const sql = await getSql();
  const rows = (await sql`SELECT * FROM package_catalog`) as Array<Record<string, unknown>>;
  return TIERS.map((tier) => {
    const r = rows.find((x) => x.tier === tier);
    return r ? rowToAdmin(r) : fallback(tier);
  });
}

export async function listPublicPackages(): Promise<PublicPackage[]> {
  return (await loadAll()).filter((p) => p.active).map(toPublic);
}

export async function isPackageActive(tier: Tier): Promise<boolean> {
  const p = (await loadAll()).find((x) => x.tier === tier);
  return !!p?.active;
}

export async function listAdminPackages(): Promise<AdminPackage[]> {
  return loadAll();
}

export async function getAdminPackage(tier: Tier): Promise<AdminPackage> {
  const all = await loadAll();
  return all.find((p) => p.tier === tier) ?? fallback(tier);
}

export async function priceMap(): Promise<Record<Tier, number>> {
  const all = await loadAll();
  return {
    standard: all.find((p) => p.tier === "standard")!.priceCents,
    pro: all.find((p) => p.tier === "pro")!.priceCents,
    premium: all.find((p) => p.tier === "premium")!.priceCents,
  };
}

export async function paymentLinkFor(tier: Tier): Promise<string> {
  const p = await getAdminPackage(tier);
  if (!p.active) throw new HttpError(404, "Unknown package");
  return p.stripePaymentLink || STRIPE_PAYMENT_LINKS[tier];
}

/** Hide or restore a package. Soft-delete: rows and paid orders are kept. */
export async function setPackageActive(tier: Tier, active: boolean, updatedBy: string): Promise<AdminPackage> {
  const all = await loadAll();
  if (active === false) {
    const remaining = all.filter((p) => p.tier !== tier && p.active);
    if (!remaining.length) {
      throw new HttpError(400, "Keep at least one package visible on the site");
    }
  }
  // Ensure a catalog row exists so the flag persists (fallbacks aren't stored).
  const current = all.find((p) => p.tier === tier) ?? fallback(tier);
  const sql = await getSql();
  await sql`
    INSERT INTO package_catalog (
      tier, name, short_name, price_cents, currency, tagline, description, best_for,
      features_json, highlighted, stripe_payment_link, active, updated_at, updated_by
    ) VALUES (
      ${current.tier}, ${current.name}, ${current.shortName}, ${current.priceCents}, 'usd',
      ${current.tagline}, ${current.description}, ${current.bestFor},
      ${JSON.stringify(current.features)}, ${current.highlighted}, ${current.stripePaymentLink},
      ${active}, now(), ${updatedBy}
    )
    ON CONFLICT (tier) DO UPDATE SET
      active = EXCLUDED.active,
      updated_at = now(),
      updated_by = EXCLUDED.updated_by
  `;
  return getAdminPackage(tier);
}

export async function savePackage(input: unknown, updatedBy: string): Promise<AdminPackage> {
  const all = await loadAll();
  const other: Partial<Record<Tier, number>> = {};
  for (const p of all) other[p.tier] = p.priceCents;
  const parsed = validatePackagePatch(input, other);
  if (!parsed.ok) throw new HttpError(400, parsed.error);
  const v: PackagePatch = parsed.value;
  const sql = await getSql();
  if (v.highlighted) {
    await sql`UPDATE package_catalog SET highlighted = FALSE WHERE tier <> ${v.tier}`;
  }
  await sql`
    INSERT INTO package_catalog (
      tier, name, short_name, price_cents, currency, tagline, description, best_for,
      features_json, highlighted, stripe_payment_link, updated_at, updated_by
    ) VALUES (
      ${v.tier}, ${v.name}, ${v.shortName}, ${v.priceCents}, 'usd', ${v.tagline}, ${v.description},
      ${v.bestFor}, ${JSON.stringify(v.features)}, ${v.highlighted}, ${v.stripePaymentLink}, now(), ${updatedBy}
    )
    ON CONFLICT (tier) DO UPDATE SET
      name = EXCLUDED.name,
      short_name = EXCLUDED.short_name,
      price_cents = EXCLUDED.price_cents,
      tagline = EXCLUDED.tagline,
      description = EXCLUDED.description,
      best_for = EXCLUDED.best_for,
      features_json = EXCLUDED.features_json,
      highlighted = EXCLUDED.highlighted,
      stripe_payment_link = EXCLUDED.stripe_payment_link,
      updated_at = now(),
      updated_by = EXCLUDED.updated_by
  `;
  return getAdminPackage(v.tier);
}
