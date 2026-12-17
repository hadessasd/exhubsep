/**
 * Admin-configurable Stripe Payment Links per product/tier.
 * Catalog defaults (SAT/ACT live URLs) win unless an admin override is set.
 */
import { getSql } from "@/lib/db";
import { ensureStripeTables } from "@/lib/server/stripe-payments";
import {
  STRIPE_PAYMENT_LINKS,
  withStripeClientReference,
} from "@/lib/data/stripe";
import { getProductBySlug, PRODUCTS, PROCTOR_WEEKLY_ID, PROCTOR_WEEKLY_LINK } from "@/lib/data/catalog";

export type BillingMode = "one_time" | "recurring";
export type BillingInterval = "week" | "month" | "year";

export type ProductPaymentLink = {
  productKey: string;
  label: string | null;
  examFamily: string | null;
  tier: string | null;
  paymentLinkUrl: string;
  buyButtonId: string | null;
  notes: string | null;
  billingMode: BillingMode;
  billingInterval: BillingInterval;
  /** Admin overrides. Null means the storefront uses the catalog default. */
  shortDescription: string | null;
  longDescription: string | null;
  featuresText: string | null;
  updatedAt?: string;
  /** Resolved URL used at checkout (override or catalog default). */
  resolvedUrl: string;
  source: "admin" | "catalog" | "empty";
};

let linksReady: Promise<void> | null = null;

export async function ensurePaymentLinkTables(): Promise<void> {
  if (linksReady) return linksReady;
  linksReady = (async () => {
    await ensureStripeTables();
    const sql = await getSql();
    await sql.query(`
CREATE TABLE IF NOT EXISTS product_payment_links (
  product_key TEXT PRIMARY KEY,
  label TEXT,
  exam_family TEXT,
  tier TEXT,
  payment_link_url TEXT NOT NULL DEFAULT '',
  buy_button_id TEXT,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`);
    await sql.query(
      `CREATE INDEX IF NOT EXISTS product_payment_links_exam_idx ON product_payment_links (exam_family)`,
    );
    for (const col of [
      `ALTER TABLE product_payment_links ADD COLUMN IF NOT EXISTS billing_mode TEXT NOT NULL DEFAULT 'one_time'`,
      `ALTER TABLE product_payment_links ADD COLUMN IF NOT EXISTS billing_interval TEXT NOT NULL DEFAULT 'month'`,
      `ALTER TABLE product_payment_links ADD COLUMN IF NOT EXISTS short_description TEXT`,
      `ALTER TABLE product_payment_links ADD COLUMN IF NOT EXISTS long_description TEXT`,
      `ALTER TABLE product_payment_links ADD COLUMN IF NOT EXISTS features_text TEXT`,
    ]) {
      try {
        await sql.query(col);
      } catch {
        try {
          await sql.query(col.replace(" IF NOT EXISTS", ""));
        } catch {
          /* exists */
        }
      }
    }
    // Seed GMAT/GRE empty placeholders
    for (const exam of ["gmat", "gre"] as const) {
      for (const tier of ["standard", "pro", "premium"] as const) {
        const key = `${exam}-${tier}`;
        const label = `${exam.toUpperCase()} ${tier[0]!.toUpperCase()}${tier.slice(1)}`;
        await sql`
          INSERT INTO product_payment_links (product_key, label, exam_family, tier, payment_link_url, notes)
          VALUES (
            ${key}, ${label}, ${exam}, ${tier}, '',
            ${"Paste Stripe Payment Link (buy.stripe.com) when ready"}
          )
          ON CONFLICT (product_key) DO NOTHING
        `;
      }
    }
    await sql`
      INSERT INTO product_payment_links (
        product_key, label, exam_family, payment_link_url, notes, billing_mode, billing_interval
      ) VALUES (
        ${PROCTOR_WEEKLY_ID},
        ${"All proctor apps"},
        ${"proctoring"},
        ${PROCTOR_WEEKLY_LINK},
        ${"$17.99 per week. Verified payment whitelists the serial. Cancel in account settings."},
        ${"recurring"},
        ${"week"}
      )
      ON CONFLICT (product_key) DO UPDATE SET
        payment_link_url = CASE
          WHEN trim(COALESCE(product_payment_links.payment_link_url, '')) = '' THEN EXCLUDED.payment_link_url
          ELSE product_payment_links.payment_link_url
        END,
        billing_mode = COALESCE(NULLIF(trim(product_payment_links.billing_mode), ''), 'recurring'),
        billing_interval = COALESCE(NULLIF(trim(product_payment_links.billing_interval), ''), 'week'),
        label = COALESCE(NULLIF(trim(product_payment_links.label), ''), EXCLUDED.label),
        updated_at = now()
    `;
  })().catch((e) => {
    linksReady = null;
    throw e;
  });
  return linksReady;
}

function catalogDefaultUrl(productKey: string): string {
  const p = getProductBySlug(productKey);
  if (p?.stripePaymentLinkUrl?.trim()) return p.stripePaymentLinkUrl.trim();
  const tier = (p?.tier ||
    (["standard", "pro", "premium"].includes(productKey)
      ? productKey
      : undefined)) as "standard" | "pro" | "premium" | undefined;
  if (tier && STRIPE_PAYMENT_LINKS[tier]) {
    return STRIPE_PAYMENT_LINKS[tier].trim();
  }
  return "";
}

function normalizeBillingMode(value: unknown): BillingMode {
  return value === "recurring" ? "recurring" : "one_time";
}

function normalizeBillingInterval(value: unknown): BillingInterval {
  if (value === "week" || value === "year" || value === "month") return value;
  return "month";
}

function clip(value: string | null | undefined, max: number): string | null {
  const text = value?.trim() ?? "";
  if (!text) return null;
  return text.slice(0, max);
}

const RETIRED_PRODUCTS = new Set(["sat-standard", "act-standard"]);

function rowToLink(
  r: Record<string, unknown>,
): Omit<ProductPaymentLink, "resolvedUrl" | "source"> {
  return {
    productKey: String(r.product_key),
    label: (r.label as string) ?? null,
    examFamily: (r.exam_family as string) ?? null,
    tier: (r.tier as string) ?? null,
    paymentLinkUrl: String(r.payment_link_url ?? ""),
    buyButtonId: (r.buy_button_id as string) ?? null,
    notes: (r.notes as string) ?? null,
    billingMode: normalizeBillingMode(r.billing_mode),
    billingInterval: normalizeBillingInterval(r.billing_interval),
    shortDescription: (r.short_description as string) ?? null,
    longDescription: (r.long_description as string) ?? null,
    featuresText: (r.features_text as string) ?? null,
    updatedAt: r.updated_at
      ? new Date(r.updated_at as string).toISOString()
      : undefined,
  };
}

function resolve(
  productKey: string,
  adminUrl: string,
): { resolvedUrl: string; source: "admin" | "catalog" | "empty" } {
  const override = adminUrl.trim();
  if (override) return { resolvedUrl: override, source: "admin" };
  const fallback = catalogDefaultUrl(productKey);
  if (fallback) return { resolvedUrl: fallback, source: "catalog" };
  return { resolvedUrl: "", source: "empty" };
}

export async function listPaymentLinks(): Promise<ProductPaymentLink[]> {
  await ensurePaymentLinkTables();
  const sql = await getSql();
  const rows = (await sql`
    SELECT * FROM product_payment_links ORDER BY exam_family NULLS LAST, tier, product_key
  `) as Array<Record<string, unknown>>;

  const fromDb = new Map(
    rows.map((r) => {
      const base = rowToLink(r);
      const res = resolve(base.productKey, base.paymentLinkUrl);
      return [base.productKey, { ...base, ...res } satisfies ProductPaymentLink];
    }),
  );

  // Ensure exam products appear even if seed lagged. SAT/ACT Standard is retired.
  const examKeys = PRODUCTS.filter(
    (p) =>
      ["sat", "act", "gmat", "gre"].includes(p.category) &&
      !RETIRED_PRODUCTS.has(p.id),
  );
  for (const p of examKeys) {
    if (fromDb.has(p.id)) continue;
    const res = resolve(p.id, "");
    fromDb.set(p.id, {
      productKey: p.id,
      label: p.name,
      examFamily: p.category,
      tier: p.tier ?? null,
      paymentLinkUrl: "",
      buyButtonId: p.stripeBuyButtonId ?? null,
      notes:
        p.category === "gmat" || p.category === "gre"
          ? "Paste Stripe Payment Link when ready"
          : null,
      billingMode: "one_time",
      billingInterval: "month",
      shortDescription: null,
      longDescription: null,
      featuresText: null,
      resolvedUrl: res.resolvedUrl,
      source: res.source,
    });
  }

  return [...fromDb.values()]
    .filter((l) => !RETIRED_PRODUCTS.has(l.productKey))
    .sort((a, b) => a.productKey.localeCompare(b.productKey));
}

export async function upsertPaymentLink(input: {
  productKey: string;
  label?: string | null;
  examFamily?: string | null;
  tier?: string | null;
  paymentLinkUrl: string;
  buyButtonId?: string | null;
  notes?: string | null;
  billingMode?: BillingMode | null;
  billingInterval?: BillingInterval | null;
  shortDescription?: string | null;
  longDescription?: string | null;
  featuresText?: string | null;
}): Promise<ProductPaymentLink> {
  await ensurePaymentLinkTables();
  const sql = await getSql();
  const key = input.productKey.trim().toLowerCase();
  if (RETIRED_PRODUCTS.has(key)) {
    throw new Error("SAT Standard and ACT Standard are no longer sold");
  }
  const url = input.paymentLinkUrl.trim();
  // Reject fake placeholders that look live but aren't real
  if (url && !/^https:\/\/buy\.stripe\.com\//i.test(url) && !/^https:\/\/stripe\.com\//i.test(url)) {
    // Allow empty; otherwise require buy.stripe.com (or stripe.com) hosts
    if (url.startsWith("http")) {
      throw new Error("Payment link must be a buy.stripe.com URL (or leave empty)");
    }
  }

  const billingMode =
    input.billingMode === "recurring" || input.billingMode === "one_time"
      ? input.billingMode
      : null;
  const billingInterval =
    input.billingInterval === "week" ||
    input.billingInterval === "month" ||
    input.billingInterval === "year"
      ? input.billingInterval
      : null;
  const shortDescription =
    input.shortDescription === undefined
      ? null
      : clip(input.shortDescription, 500);
  const longDescription =
    input.longDescription === undefined
      ? null
      : clip(input.longDescription, 4000);
  const featuresText =
    input.featuresText === undefined ? null : clip(input.featuresText, 4000);
  const copyProvided = input.shortDescription !== undefined;

  await sql`
    INSERT INTO product_payment_links (
      product_key, label, exam_family, tier, payment_link_url, buy_button_id, notes,
      billing_mode, billing_interval, short_description, long_description, features_text,
      updated_at
    ) VALUES (
      ${key},
      ${input.label?.trim() || null},
      ${input.examFamily?.trim() || null},
      ${input.tier?.trim() || null},
      ${url},
      ${input.buyButtonId?.trim() || null},
      ${input.notes?.trim() || null},
      ${billingMode ?? "one_time"},
      ${billingInterval ?? "month"},
      ${shortDescription},
      ${longDescription},
      ${featuresText},
      now()
    )
    ON CONFLICT (product_key) DO UPDATE SET
      label = COALESCE(EXCLUDED.label, product_payment_links.label),
      exam_family = COALESCE(EXCLUDED.exam_family, product_payment_links.exam_family),
      tier = COALESCE(EXCLUDED.tier, product_payment_links.tier),
      payment_link_url = EXCLUDED.payment_link_url,
      buy_button_id = COALESCE(EXCLUDED.buy_button_id, product_payment_links.buy_button_id),
      notes = COALESCE(EXCLUDED.notes, product_payment_links.notes),
      billing_mode = COALESCE(${billingMode}, product_payment_links.billing_mode),
      billing_interval = COALESCE(${billingInterval}, product_payment_links.billing_interval),
      short_description = CASE WHEN ${copyProvided} THEN ${shortDescription} ELSE product_payment_links.short_description END,
      long_description = CASE WHEN ${copyProvided} THEN ${longDescription} ELSE product_payment_links.long_description END,
      features_text = CASE WHEN ${copyProvided} THEN ${featuresText} ELSE product_payment_links.features_text END,
      updated_at = now()
  `;

  const rows = (await sql`
    SELECT * FROM product_payment_links WHERE product_key = ${key} LIMIT 1
  `) as Array<Record<string, unknown>>;
  const base = rowToLink(rows[0]!);
  const res = resolve(base.productKey, base.paymentLinkUrl);
  return { ...base, ...res };
}

export async function resolvePaymentLinkForProduct(
  productKey: string,
): Promise<{ url: string; checkoutUrl: string; source: "admin" | "catalog" | "empty" }> {
  await ensurePaymentLinkTables();
  const sql = await getSql();
  const key = productKey.trim().toLowerCase();
  const rows = (await sql`
    SELECT payment_link_url FROM product_payment_links WHERE product_key = ${key} LIMIT 1
  `) as Array<{ payment_link_url: string }>;
  const adminUrl = rows[0]?.payment_link_url ?? "";
  const res = resolve(key, adminUrl);
  return {
    url: res.resolvedUrl,
    checkoutUrl: res.resolvedUrl
      ? withStripeClientReference(res.resolvedUrl, key)
      : "",
    source: res.source,
  };
}

export function splitFeatureLines(text: string | null | undefined): string[] | null {
  if (!text?.trim()) return null;
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 24);
  return lines.length ? lines : null;
}

/** Whitelist window for a recurring plan, plus 2 days so a late invoice does not drop access. */
export function recurringAccessUntil(
  interval: BillingInterval,
  from = new Date(),
): string {
  const d = new Date(from);
  if (interval === "week") d.setUTCDate(d.getUTCDate() + 7);
  else if (interval === "year") d.setUTCDate(d.getUTCDate() + 366);
  else d.setUTCDate(d.getUTCDate() + 31);
  d.setUTCDate(d.getUTCDate() + 2);
  return d.toISOString();
}

export async function getProductBilling(productKey: string): Promise<{
  billingMode: BillingMode;
  billingInterval: BillingInterval;
}> {
  await ensurePaymentLinkTables();
  const sql = await getSql();
  const key = productKey.trim().toLowerCase();
  const rows = (await sql`
    SELECT billing_mode, billing_interval
    FROM product_payment_links
    WHERE product_key = ${key}
    LIMIT 1
  `) as Array<{ billing_mode: string | null; billing_interval: string | null }>;
  if (!rows[0] && (key === PROCTOR_WEEKLY_ID || key === "proctor")) {
    return { billingMode: "recurring", billingInterval: "week" };
  }
  return {
    billingMode: normalizeBillingMode(rows[0]?.billing_mode),
    billingInterval: normalizeBillingInterval(rows[0]?.billing_interval),
  };
}

export async function listPublicCatalogSettings(): Promise<
  Array<{
    productKey: string;
    billingMode: BillingMode;
    billingInterval: BillingInterval;
    shortDescription: string | null;
    longDescription: string | null;
    features: string[] | null;
  }>
> {
  const links = await listPaymentLinks();
  return links.map((l) => ({
    productKey: l.productKey,
    billingMode: l.billingMode,
    billingInterval: l.billingInterval,
    shortDescription: l.shortDescription,
    longDescription: l.longDescription,
    features: splitFeatureLines(l.featuresText),
  }));
}
