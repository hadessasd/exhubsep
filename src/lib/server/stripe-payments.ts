/**
 * Stripe payment records, unified fulfillment (whitelisting + Google Drive delivery),
 * recurring subscription lifecycle sync (Stripe SDK v22 / API 2025+ compatible),
 * and customer subscription cancellation / resumption.
 */
import { createHash, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type Stripe from "stripe";
import { getSql } from "@/lib/db";
import {
  attachSalePayment,
  getSale,
  markSaleDelivered,
  splitClientRef,
} from "@/lib/server/sale-records";
import { PROCTOR_WEEKLY_ID } from "@/lib/data/catalog";

export type ProductKind =
  | "sat"
  | "act"
  | "gmat"
  | "gre"
  | "proctor"
  | "research"
  | "internship"
  | "bundle"
  | "tools"
  | "contests"
  | "unknown";

export type StripePayment = {
  id: string;
  sessionId: string;
  paymentIntent: string | null;
  amountCents: number;
  currency: string;
  productKey: string;
  productLabel: string | null;
  customerEmail: string | null;
  userId: string | null;
  status: string;
  consumed: boolean;
  consumeCount: number;
  maxSerials: number;
  serviceToken: string | null;
  metaJson: string | null;
  subscriptionId: string | null;
  subscriptionStatus: string | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  billingInterval: string | null;
  createdAt?: string;
};

export type StripePurchaseLog = {
  id: string;
  kind: "checkout" | "invoice";
  stripeRef: string;
  sessionId: string | null;
  paymentIntent: string | null;
  chargeId: string | null;
  invoiceId: string | null;
  subscriptionId: string | null;
  customerId: string | null;
  customerEmail: string | null;
  amountCents: number;
  currency: string;
  productKey: string | null;
  productLabel: string | null;
  status: string;
  receiptUrl: string | null;
  createdAt?: string;
};

function uid(prefix: string) {
  return `${prefix}_${randomBytes(10).toString("hex")}`;
}

function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const d = new Date(value as string | number);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function isBareTierKey(key: string | null | undefined): boolean {
  const k = (key || "").trim().toLowerCase();
  return k === "standard" || k === "pro" || k === "premium";
}

let ready: Promise<void> | null = null;

export async function ensureStripeTables(): Promise<void> {
  if (ready) return ready;
  ready = (async () => {
    const sql = await getSql();
    await sql.query(`
CREATE TABLE IF NOT EXISTS stripe_payments (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL UNIQUE,
  payment_intent TEXT,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'usd',
  product_key TEXT NOT NULL DEFAULT 'unknown',
  product_label TEXT,
  customer_email TEXT,
  user_id TEXT,
  status TEXT NOT NULL DEFAULT 'paid',
  consumed BOOLEAN NOT NULL DEFAULT false,
  consume_count INTEGER NOT NULL DEFAULT 0,
  max_serials INTEGER NOT NULL DEFAULT 2,
  service_token TEXT,
  meta_json TEXT,
  subscription_id TEXT,
  subscription_status TEXT,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
  current_period_end TIMESTAMPTZ,
  billing_interval TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`);
    await sql.query(
      `CREATE INDEX IF NOT EXISTS stripe_payments_product_idx ON stripe_payments (product_key)`,
    );
    for (const col of [
      `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS subscription_id TEXT`,
      `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS user_id TEXT`,
      `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS subscription_status TEXT`,
      `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT false`,
      `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS current_period_end TIMESTAMPTZ`,
      `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS billing_interval TEXT`,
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
    await sql.query(`
CREATE TABLE IF NOT EXISTS stripe_purchase_log (
  id TEXT PRIMARY KEY,
  stripe_ref TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  session_id TEXT,
  payment_intent TEXT,
  charge_id TEXT,
  invoice_id TEXT,
  subscription_id TEXT,
  customer_id TEXT,
  customer_email TEXT,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'usd',
  product_key TEXT,
  product_label TEXT,
  status TEXT NOT NULL DEFAULT 'paid',
  receipt_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`);
    await sql.query(
      `CREATE INDEX IF NOT EXISTS stripe_purchase_log_created_idx ON stripe_purchase_log (created_at)`,
    );
    await sql.query(`
CREATE TABLE IF NOT EXISTS service_projects (
  id TEXT PRIMARY KEY,
  public_token TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  stripe_session_id TEXT,
  contact_method TEXT,
  contact_value TEXT,
  progress INTEGER NOT NULL DEFAULT 0,
  delivery_url TEXT,
  status TEXT NOT NULL DEFAULT 'in_progress',
  title TEXT,
  notes TEXT,
  admin_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`);
    await sql.query(`
CREATE TABLE IF NOT EXISTS delivery_assets (
  id TEXT PRIMARY KEY,
  scope_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  category TEXT,
  tier TEXT,
  os TEXT,
  file_url TEXT,
  message TEXT,
  steps TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`);
    for (const col of [
      `ALTER TABLE delivery_assets ADD COLUMN IF NOT EXISTS file_name TEXT`,
      `ALTER TABLE delivery_assets ADD COLUMN IF NOT EXISTS file_mime TEXT`,
      `ALTER TABLE delivery_assets ADD COLUMN IF NOT EXISTS file_data TEXT`,
      `ALTER TABLE delivery_assets ADD COLUMN IF NOT EXISTS instructions TEXT`,
      `ALTER TABLE delivery_assets ADD COLUMN IF NOT EXISTS external_url TEXT`,
    ]) {
      try {
        await sql.query(col);
      } catch {
        /* exists */
      }
    }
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
    for (const col of [
      `ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS product_key TEXT`,
      `ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'manual'`,
      `ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS stripe_session_id TEXT`,
      `ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS raw_serial_note TEXT`,
      `ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS approx_location TEXT`,
      `ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT`,
      `ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS billing_mode TEXT`,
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
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

/**
 * Stripe SDK v22 / API 2025-03-31+ safe extractors.
 * Stripe moved `subscription.current_period_end` onto `subscription.items.data[*].current_period_end`
 * and moved `invoice.subscription` onto `invoice.parent.subscription_details.subscription`.
 * These helpers support BOTH legacy and 2025+/2026+ Stripe payloads.
 */
export function extractPeriodEndFromSubscription(sub: unknown): string | null {
  if (!sub || typeof sub !== "object") return null;
  const s = sub as {
    current_period_end?: number | null;
    cancel_at?: number | null;
    trial_end?: number | null;
    items?: {
      data?: Array<{
        current_period_end?: number | null;
      }>;
    } | null;
  };
  let best = 0;
  if (typeof s.current_period_end === "number" && s.current_period_end > best) {
    best = s.current_period_end;
  }
  for (const item of s.items?.data ?? []) {
    if (
      typeof item?.current_period_end === "number" &&
      item.current_period_end > best
    ) {
      best = item.current_period_end;
    }
  }
  if (!best && typeof s.cancel_at === "number" && s.cancel_at > 0) {
    best = s.cancel_at;
  }
  if (!best && typeof s.trial_end === "number" && s.trial_end > 0) {
    best = s.trial_end;
  }
  return best > 0 ? new Date(best * 1000).toISOString() : null;
}

export function extractIntervalFromSubscription(
  sub: unknown,
): "week" | "month" | "year" | null {
  if (!sub || typeof sub !== "object") return null;
  const s = sub as {
    items?: {
      data?: Array<{
        price?: { recurring?: { interval?: string | null } | null } | null;
        plan?: { interval?: string | null } | null;
      }>;
    } | null;
    plan?: { interval?: string | null } | null;
  };
  const first = s.items?.data?.[0];
  const raw =
    first?.price?.recurring?.interval ||
    first?.plan?.interval ||
    s.plan?.interval ||
    null;
  if (raw === "week" || raw === "month" || raw === "year") return raw;
  return null;
}

export function extractSubscriptionIdFromInvoice(invoice: unknown): string | null {
  if (!invoice || typeof invoice !== "object") return null;
  const inv = invoice as {
    subscription?: string | { id?: string } | null;
    parent?: {
      subscription_details?: {
        subscription?: string | { id?: string } | null;
      } | null;
    } | null;
    lines?: {
      data?: Array<{
        subscription?: string | { id?: string } | null;
        parent?: {
          subscription_item_details?: {
            subscription?: string | { id?: string } | null;
          } | null;
        } | null;
      }>;
    } | null;
  };
  const direct =
    typeof inv.subscription === "string"
      ? inv.subscription
      : inv.subscription?.id;
  if (direct) return direct;
  const fromParent =
    typeof inv.parent?.subscription_details?.subscription === "string"
      ? inv.parent.subscription_details.subscription
      : inv.parent?.subscription_details?.subscription?.id;
  if (fromParent) return fromParent;
  for (const line of inv.lines?.data ?? []) {
    const fromLine =
      typeof line.subscription === "string"
        ? line.subscription
        : line.subscription?.id;
    if (fromLine) return fromLine;
    const fromItemParent =
      typeof line.parent?.subscription_item_details?.subscription === "string"
        ? line.parent.subscription_item_details.subscription
        : line.parent?.subscription_item_details?.subscription?.id;
    if (fromItemParent) return fromItemParent;
  }
  return null;
}

export function extractPeriodEndFromInvoice(invoice: unknown): string | null {
  if (!invoice || typeof invoice !== "object") return null;
  const inv = invoice as {
    period_end?: number | null;
    lines?: {
      data?: Array<{
        period?: { end?: number | null } | null;
      }>;
    } | null;
  };
  let best = 0;
  for (const line of inv.lines?.data ?? []) {
    if (typeof line?.period?.end === "number" && line.period.end > best) {
      best = line.period.end;
    }
  }
  if (!best && typeof inv.period_end === "number" && inv.period_end > 0) {
    best = inv.period_end;
  }
  return best > 0 ? new Date(best * 1000).toISOString() : null;
}

export function extractPaymentIntentFromInvoice(invoice: unknown): string | null {
  if (!invoice || typeof invoice !== "object") return null;
  const inv = invoice as {
    payment_intent?: string | { id?: string } | null;
    payments?: {
      data?: Array<{
        payment?: {
          payment_intent?: string | { id?: string } | null;
        } | null;
      }>;
    } | null;
  };
  const direct =
    typeof inv.payment_intent === "string"
      ? inv.payment_intent
      : inv.payment_intent?.id;
  if (direct) return direct;
  for (const p of inv.payments?.data ?? []) {
    const pi =
      typeof p?.payment?.payment_intent === "string"
        ? p.payment.payment_intent
        : p?.payment?.payment_intent?.id;
    if (pi) return pi;
  }
  return null;
}

export function extractChargeFromInvoice(invoice: unknown): string | null {
  if (!invoice || typeof invoice !== "object") return null;
  const inv = invoice as {
    charge?: string | { id?: string } | null;
    payments?: {
      data?: Array<{
        payment?: {
          charge?: string | { id?: string } | null;
        } | null;
      }>;
    } | null;
  };
  const direct = typeof inv.charge === "string" ? inv.charge : inv.charge?.id;
  if (direct) return direct;
  for (const p of inv.payments?.data ?? []) {
    const ch =
      typeof p?.payment?.charge === "string"
        ? p.payment.charge
        : p?.payment?.charge?.id;
    if (ch) return ch;
  }
  return null;
}

export function extractMetadataFromInvoice(invoice: unknown): Record<string, string> {
  if (!invoice || typeof invoice !== "object") return {};
  const inv = invoice as {
    metadata?: Record<string, string> | null;
    subscription_details?: { metadata?: Record<string, string> | null } | null;
    parent?: {
      subscription_details?: { metadata?: Record<string, string> | null } | null;
    } | null;
  };
  return {
    ...(inv.subscription_details?.metadata ?? {}),
    ...(inv.parent?.subscription_details?.metadata ?? {}),
    ...(inv.metadata ?? {}),
  };
}

export function productKeyFromAmount(
  cents: number,
  mode?: string | null,
): string {
  if (mode === "subscription" && cents >= 1500 && cents <= 2500) {
    return PROCTOR_WEEKLY_ID;
  }
  if (cents >= 1600 && cents <= 1999) return PROCTOR_WEEKLY_ID;
  if (cents >= 86000 && cents <= 94000) return "premium";
  if (cents >= 78000 && cents <= 83000) return "research";
  if (cents >= 72000 && cents <= 77500) return "internship";
  if (cents >= 42000 && cents <= 48000) return "pro";
  if (cents >= 17000 && cents <= 22000) return "standard";
  return "unknown";
}

export function inferProductKeyFromText(text: string | null | undefined): string | null {
  const s = (text || "").trim().toLowerCase();
  if (!s) return null;
  if (/\bresearch\b/.test(s)) return "research";
  if (/\binternship\b/.test(s)) return "internship";
  // Check bundle BEFORE lockdown/proctor so "SAT + ACT + LockDown Bundle" isn't routed to weekly proctor
  if (/\bbundle\b/.test(s)) return "bundle-pro-sat-act-lockdown";
  if (/\bproctor|lockdown|honorlock|proctorio|examplify|respondus|safe exam\b/.test(s)) {
    return PROCTOR_WEEKLY_ID;
  }
  const tier = /\bpremium\b/.test(s)
    ? "premium"
    : /\bpro\b/.test(s)
      ? "pro"
      : /\bstandard\b/.test(s)
        ? "standard"
        : null;
  if (/\bsat\b/.test(s)) return tier ? `sat-${tier}` : "sat-pro";
  if (/\bact\b/.test(s)) return tier ? `act-${tier}` : "act-pro";
  if (/\bgmat\b/.test(s)) return tier ? `gmat-${tier}` : "gmat-pro";
  if (/\bgre\b/.test(s)) return tier ? `gre-${tier}` : "gre-pro";
  if (tier) return tier;
  return null;
}

export type StripeSessionLike = {
  id: string;
  payment_status?: string | null;
  status?: string | null;
  amount_total?: number | null;
  amount_subtotal?: number | null;
  currency?: string | null;
  client_reference_id?: string | null;
  payment_intent?:
    | string
    | {
        id?: string;
        latest_charge?: string | { id?: string; receipt_url?: string | null } | null;
      }
    | null;
  customer_details?: {
    email?: string | null;
    name?: string | null;
    address?: {
      country?: string | null;
      state?: string | null;
      city?: string | null;
    } | null;
  } | null;
  customer_email?: string | null;
  metadata?: Record<string, string> | null;
  mode?: string | null;
  subscription?:
    | string
    | {
        id?: string;
        status?: string | null;
        cancel_at_period_end?: boolean | null;
        current_period_end?: number | null;
        cancel_at?: number | null;
        metadata?: Record<string, string> | null;
        items?: {
          data?: Array<{
            current_period_end?: number | null;
            price?: { recurring?: { interval?: string | null } | null } | null;
          }>;
        } | null;
      }
    | null;
  customer?: string | { id?: string; email?: string | null } | null;
  invoice?: string | { id?: string } | null;
  line_items?: {
    data?: Array<{
      description?: string | null;
      price?: {
        nickname?: string | null;
        recurring?: { interval?: string | null } | null;
        metadata?: Record<string, string> | null;
        product?:
          | string
          | {
              name?: string | null;
              metadata?: Record<string, string> | null;
            }
          | null;
      } | null;
    }>;
  } | null;
};

export function isStripeSessionPaid(session: {
  payment_status?: string | null;
  status?: string | null;
}): boolean {
  if (
    session.payment_status === "paid" ||
    session.payment_status === "no_payment_required"
  ) {
    return true;
  }
  return session.status === "complete" && session.payment_status !== "unpaid";
}

export function resolveProductFromStripeSession(
  session: StripeSessionLike,
  fallbackKey?: string | null,
): {
  productKey: string;
  productLabel: string | null;
  saleId: string | null;
  userId: string | null;
  billingInterval: "week" | "month" | "year" | null;
} {
  const refRaw = session.client_reference_id?.trim() || "";
  const parsed = splitClientRef(refRaw);
  const subObj =
    session.subscription && typeof session.subscription === "object"
      ? session.subscription
      : null;
  const subMeta = subObj?.metadata ?? {};

  const metaKey =
    session.metadata?.product_key?.trim() ||
    session.metadata?.productKey?.trim() ||
    session.metadata?.product?.trim() ||
    subMeta.product_key?.trim() ||
    subMeta.productKey?.trim() ||
    "";

  let lineKey: string | null = null;
  let lineLabel: string | null = null;
  let lineInterval: "week" | "month" | "year" | null = null;
  for (const item of session.line_items?.data ?? []) {
    const recInt = item.price?.recurring?.interval;
    if (recInt === "week" || recInt === "month" || recInt === "year") {
      lineInterval = recInt;
    }
    const priceMeta = item.price?.metadata;
    const prod =
      item.price?.product && typeof item.price.product === "object"
        ? item.price.product
        : null;
    const prodMeta = prod?.metadata;
    const explicit =
      priceMeta?.product_key ||
      priceMeta?.productKey ||
      prodMeta?.product_key ||
      prodMeta?.productKey;
    if (explicit?.trim()) {
      lineKey = explicit.trim().toLowerCase();
      lineLabel = prod?.name || item.description || item.price?.nickname || null;
      break;
    }
    const text = [prod?.name, item.description, item.price?.nickname]
      .filter(Boolean)
      .join(" ");
    if (!lineLabel && text) lineLabel = text.slice(0, 120);
    const inferred = inferProductKeyFromText(text);
    if (inferred) {
      lineKey = inferred;
      break;
    }
  }

  const amountForMatch =
    (typeof session.amount_subtotal === "number" && session.amount_subtotal > 0
      ? session.amount_subtotal
      : session.amount_total) ?? 0;

  let productKey =
    parsed.productKey ||
    metaKey ||
    lineKey ||
    productKeyFromAmount(amountForMatch, session.mode);

  if (
    isWeeklyProctorCheckout({
      productKey,
      amountCents: amountForMatch,
      mode: session.mode,
    })
  ) {
    productKey = PROCTOR_WEEKLY_ID;
  }

  if (
    (!productKey || productKey === "unknown" || isBareTierKey(productKey)) &&
    fallbackKey &&
    fallbackKey !== "unknown" &&
    !isBareTierKey(fallbackKey)
  ) {
    productKey = fallbackKey;
  } else if ((!productKey || productKey === "unknown") && fallbackKey && fallbackKey !== "unknown") {
    productKey = fallbackKey;
  }

  const productLabel =
    session.metadata?.product_label?.trim() ||
    subMeta.product_label?.trim() ||
    lineLabel ||
    (productKey === PROCTOR_WEEKLY_ID
      ? "Universal Proctor Weekly (HiddenMac)"
      : null);

  const metaInterval =
    session.metadata?.billing_interval || subMeta.billing_interval || null;
  const subInterval = extractIntervalFromSubscription(subObj);
  const billingInterval: "week" | "month" | "year" | null =
    subInterval ||
    lineInterval ||
    (metaInterval === "week" || metaInterval === "month" || metaInterval === "year"
      ? metaInterval
      : null);

  return {
    productKey: productKey || "unknown",
    productLabel,
    saleId:
      parsed.saleId ||
      session.metadata?.sale_id?.trim() ||
      session.metadata?.saleId?.trim() ||
      subMeta.sale_id?.trim() ||
      null,
    userId:
      session.metadata?.user_id?.trim() ||
      subMeta.user_id?.trim() ||
      null,
    billingInterval,
  };
}

export function classifyProductKey(key: string): {
  kind: ProductKind;
  exam?: "sat" | "act" | "gmat" | "gre";
  tier?: "standard" | "pro" | "premium";
  flow: "os_serial" | "progress" | "proctor_serial";
} {
  const k = (key || "unknown").toLowerCase();

  if (k === "research" || k.startsWith("research")) {
    return { kind: "research", flow: "progress" };
  }
  if (k === "internship" || k.startsWith("intern")) {
    return { kind: "internship", flow: "progress" };
  }
  if (k === "premium" || k === "pro" || k === "standard") {
    return {
      kind: "unknown",
      tier: k as "standard" | "pro" | "premium",
      flow: "os_serial",
    };
  }
  if (k.includes("bundle")) {
    return { kind: "bundle", flow: "os_serial" };
  }
  if (k.startsWith("sat-") || k === "sat") {
    const tier = k.includes("premium")
      ? "premium"
      : k.includes("pro")
        ? "pro"
        : "standard";
    return { kind: "sat", exam: "sat", tier, flow: "os_serial" };
  }
  if (k.startsWith("act-") || k === "act") {
    const tier = k.includes("premium")
      ? "premium"
      : k.includes("pro")
        ? "pro"
        : "standard";
    return { kind: "act", exam: "act", tier, flow: "os_serial" };
  }
  if (k.startsWith("gmat-") || k === "gmat") {
    const tier = k.includes("premium")
      ? "premium"
      : k.includes("pro")
        ? "pro"
        : "standard";
    return { kind: "gmat", exam: "gmat", tier, flow: "os_serial" };
  }
  if (k.startsWith("gre-") || k === "gre") {
    const tier = k.includes("premium")
      ? "premium"
      : k.includes("pro")
        ? "pro"
        : "standard";
    return { kind: "gre", exam: "gre", tier, flow: "os_serial" };
  }
  if (
    k.startsWith("proctor") ||
    k.includes("lockdown") ||
    k.includes("honor") ||
    k.includes("proctorio")
  ) {
    return { kind: "proctor", flow: "proctor_serial" };
  }
  if (k.startsWith("contest") || k.startsWith("tool")) {
    return { kind: "tools", flow: "proctor_serial" };
  }
  return { kind: "unknown", flow: "os_serial" };
}

function rowToPayment(r: Record<string, unknown>): StripePayment {
  return {
    id: String(r.id),
    sessionId: String(r.session_id),
    paymentIntent: (r.payment_intent as string) ?? null,
    amountCents: Number(r.amount_cents ?? 0),
    currency: String(r.currency ?? "usd"),
    productKey: String(r.product_key ?? "unknown"),
    productLabel: (r.product_label as string) ?? null,
    customerEmail: (r.customer_email as string) ?? null,
    userId: (r.user_id as string) ?? null,
    status: String(r.status ?? "paid"),
    consumed: Boolean(r.consumed),
    consumeCount: Number(r.consume_count ?? 0),
    maxSerials: Number(r.max_serials ?? 2),
    serviceToken: (r.service_token as string) ?? null,
    metaJson: (r.meta_json as string) ?? null,
    subscriptionId: (r.subscription_id as string) ?? null,
    subscriptionStatus: (r.subscription_status as string) ?? null,
    cancelAtPeriodEnd: r.cancel_at_period_end === true || r.cancel_at_period_end === "true",
    currentPeriodEnd: isoOrNull(r.current_period_end),
    billingInterval: (r.billing_interval as string) ?? null,
    createdAt: isoOrNull(r.created_at) ?? undefined,
  };
}

export async function upsertPaidSession(input: {
  sessionId: string;
  paymentIntent?: string | null;
  amountCents: number;
  currency?: string;
  productKey?: string;
  productLabel?: string | null;
  customerEmail?: string | null;
  userId?: string | null;
  subscriptionId?: string | null;
  subscriptionStatus?: string | null;
  cancelAtPeriodEnd?: boolean | null;
  currentPeriodEnd?: string | null;
  billingInterval?: string | null;
  chargeId?: string | null;
  customerId?: string | null;
  invoiceId?: string | null;
  receiptUrl?: string | null;
  meta?: Record<string, unknown>;
}): Promise<StripePayment> {
  await ensureStripeTables();
  const sql = await getSql();
  const incomingKey =
    input.productKey?.trim() ||
    productKeyFromAmount(input.amountCents) ||
    "unknown";

  const existing = (await sql`
    SELECT * FROM stripe_payments WHERE session_id = ${input.sessionId} LIMIT 1
  `) as Array<Record<string, unknown>>;

  if (existing[0]) {
    const prev = rowToPayment(existing[0]);
    // Never downgrade a specific product key (e.g. sat-pro) to unknown or a bare tier
    const prevSpecific = prev.productKey && prev.productKey !== "unknown" && !isBareTierKey(prev.productKey);
    const incomingSpecific = incomingKey && incomingKey !== "unknown" && !isBareTierKey(incomingKey);
    const productKey = incomingSpecific
      ? incomingKey
      : prevSpecific
        ? prev.productKey
        : incomingKey !== "unknown"
          ? incomingKey
          : prev.productKey || "unknown";

    const nextAmount = input.amountCents > 0 ? input.amountCents : prev.amountCents;
    const nextCancelAtEnd =
      typeof input.cancelAtPeriodEnd === "boolean"
        ? input.cancelAtPeriodEnd
        : prev.cancelAtPeriodEnd;

    await sql`
      UPDATE stripe_payments SET
        payment_intent = COALESCE(${input.paymentIntent ?? null}, payment_intent),
        amount_cents = ${nextAmount},
        currency = ${input.currency ?? prev.currency ?? "usd"},
        product_key = ${productKey},
        product_label = COALESCE(${input.productLabel ?? null}, product_label),
        customer_email = COALESCE(${input.customerEmail ?? null}, customer_email),
        user_id = COALESCE(${input.userId ?? null}, user_id),
        subscription_id = COALESCE(${input.subscriptionId ?? null}, subscription_id),
        subscription_status = COALESCE(${input.subscriptionStatus ?? null}, subscription_status),
        cancel_at_period_end = ${nextCancelAtEnd},
        current_period_end = COALESCE(${input.currentPeriodEnd ?? null}::timestamptz, current_period_end),
        billing_interval = COALESCE(${input.billingInterval ?? null}, billing_interval),
        status = 'paid',
        meta_json = COALESCE(${input.meta ? JSON.stringify(input.meta) : null}, meta_json),
        updated_at = now()
      WHERE session_id = ${input.sessionId}
    `;
    const rows = (await sql`
      SELECT * FROM stripe_payments WHERE session_id = ${input.sessionId} LIMIT 1
    `) as Array<Record<string, unknown>>;
    const payment = rowToPayment(rows[0]!);
    await recordPurchaseLog({
      kind: "checkout",
      stripeRef: input.sessionId,
      sessionId: input.sessionId,
      paymentIntent: input.paymentIntent ?? payment.paymentIntent,
      chargeId: input.chargeId,
      invoiceId: input.invoiceId,
      subscriptionId: input.subscriptionId ?? payment.subscriptionId,
      customerId: input.customerId,
      customerEmail: input.customerEmail ?? payment.customerEmail,
      amountCents: nextAmount,
      currency: input.currency ?? "usd",
      productKey: payment.productKey,
      productLabel: input.productLabel ?? payment.productLabel,
      receiptUrl: input.receiptUrl,
    });
    return payment;
  }

  const maxSerials =
    incomingKey === "research" || incomingKey === "internship" ? 1 : 2;
  const id = uid("pay");
  await sql`
    INSERT INTO stripe_payments (
      id, session_id, payment_intent, amount_cents, currency,
      product_key, product_label, customer_email, user_id, status,
      consumed, consume_count, max_serials, meta_json,
      subscription_id, subscription_status, cancel_at_period_end,
      current_period_end, billing_interval
    ) VALUES (
      ${id}, ${input.sessionId}, ${input.paymentIntent ?? null},
      ${input.amountCents}, ${input.currency ?? "usd"},
      ${incomingKey}, ${input.productLabel ?? null},
      ${input.customerEmail ?? null}, ${input.userId ?? null}, 'paid',
      false, 0, ${maxSerials},
      ${input.meta ? JSON.stringify(input.meta) : null},
      ${input.subscriptionId ?? null},
      ${input.subscriptionStatus ?? (input.subscriptionId ? "active" : null)},
      ${Boolean(input.cancelAtPeriodEnd)},
      ${input.currentPeriodEnd ?? null},
      ${input.billingInterval ?? null}
    )
  `;
  const rows = (await sql`
    SELECT * FROM stripe_payments WHERE id = ${id} LIMIT 1
  `) as Array<Record<string, unknown>>;
  const payment = rowToPayment(rows[0]!);
  await recordPurchaseLog({
    kind: "checkout",
    stripeRef: input.sessionId,
    sessionId: input.sessionId,
    paymentIntent: input.paymentIntent,
    chargeId: input.chargeId,
    invoiceId: input.invoiceId,
    subscriptionId: input.subscriptionId,
    customerId: input.customerId,
    customerEmail: input.customerEmail,
    amountCents: input.amountCents,
    currency: input.currency ?? "usd",
    productKey: payment.productKey,
    productLabel: input.productLabel,
    receiptUrl: input.receiptUrl,
  });
  return payment;
}

export async function updatePaymentProductKey(
  sessionId: string,
  productKey: string,
): Promise<void> {
  const sid = sessionId.trim();
  const pk = productKey.trim().toLowerCase();
  if (!sid || !pk) return;
  await ensureStripeTables();
  const sql = await getSql();
  await sql`
    UPDATE stripe_payments
    SET product_key = ${pk}, updated_at = now()
    WHERE session_id = ${sid}
  `;
}

export async function getPaymentBySession(
  sessionId: string,
): Promise<StripePayment | null> {
  await ensureStripeTables();
  const sql = await getSql();
  const rows = (await sql`
    SELECT * FROM stripe_payments WHERE session_id = ${sessionId} LIMIT 1
  `) as Array<Record<string, unknown>>;
  return rows[0] ? rowToPayment(rows[0]) : null;
}

export async function recordPurchaseLog(input: {
  kind: "checkout" | "invoice";
  stripeRef: string;
  sessionId?: string | null;
  paymentIntent?: string | null;
  chargeId?: string | null;
  invoiceId?: string | null;
  subscriptionId?: string | null;
  customerId?: string | null;
  customerEmail?: string | null;
  amountCents?: number;
  currency?: string | null;
  productKey?: string | null;
  productLabel?: string | null;
  status?: string | null;
  receiptUrl?: string | null;
}): Promise<void> {
  const ref = input.stripeRef.trim();
  if (!ref) return;
  await ensureStripeTables();
  const sql = await getSql();
  const id = uid("plog");
  await sql`
    INSERT INTO stripe_purchase_log (
      id, stripe_ref, kind, session_id, payment_intent, charge_id, invoice_id,
      subscription_id, customer_id, customer_email, amount_cents, currency,
      product_key, product_label, status, receipt_url
    ) VALUES (
      ${id}, ${ref}, ${input.kind},
      ${input.sessionId ?? null},
      ${input.paymentIntent ?? null},
      ${input.chargeId ?? null},
      ${input.invoiceId ?? null},
      ${input.subscriptionId ?? null},
      ${input.customerId ?? null},
      ${input.customerEmail ?? null},
      ${input.amountCents ?? 0},
      ${input.currency || "usd"},
      ${input.productKey ?? null},
      ${input.productLabel ?? null},
      ${input.status || "paid"},
      ${input.receiptUrl ?? null}
    )
    ON CONFLICT (stripe_ref) DO UPDATE SET
      payment_intent = COALESCE(EXCLUDED.payment_intent, stripe_purchase_log.payment_intent),
      charge_id = COALESCE(EXCLUDED.charge_id, stripe_purchase_log.charge_id),
      invoice_id = COALESCE(EXCLUDED.invoice_id, stripe_purchase_log.invoice_id),
      subscription_id = COALESCE(EXCLUDED.subscription_id, stripe_purchase_log.subscription_id),
      customer_id = COALESCE(EXCLUDED.customer_id, stripe_purchase_log.customer_id),
      customer_email = COALESCE(EXCLUDED.customer_email, stripe_purchase_log.customer_email),
      amount_cents = CASE WHEN EXCLUDED.amount_cents > 0 THEN EXCLUDED.amount_cents ELSE stripe_purchase_log.amount_cents END,
      product_key = COALESCE(EXCLUDED.product_key, stripe_purchase_log.product_key),
      product_label = COALESCE(EXCLUDED.product_label, stripe_purchase_log.product_label),
      receipt_url = COALESCE(EXCLUDED.receipt_url, stripe_purchase_log.receipt_url),
      status = EXCLUDED.status
  `;
}

function rowToPurchase(r: Record<string, unknown>): StripePurchaseLog {
  return {
    id: String(r.id),
    kind: r.kind === "invoice" ? "invoice" : "checkout",
    stripeRef: String(r.stripe_ref),
    sessionId: (r.session_id as string) ?? null,
    paymentIntent: (r.payment_intent as string) ?? null,
    chargeId: (r.charge_id as string) ?? null,
    invoiceId: (r.invoice_id as string) ?? null,
    subscriptionId: (r.subscription_id as string) ?? null,
    customerId: (r.customer_id as string) ?? null,
    customerEmail: (r.customer_email as string) ?? null,
    amountCents: Number(r.amount_cents ?? 0),
    currency: String(r.currency ?? "usd"),
    productKey: (r.product_key as string) ?? null,
    productLabel: (r.product_label as string) ?? null,
    status: String(r.status ?? "paid"),
    receiptUrl: (r.receipt_url as string) ?? null,
    createdAt: isoOrNull(r.created_at) ?? undefined,
  };
}

/** Admin log of checkout sessions and paid invoices, including older stripe_payments rows. */
export async function listStripePurchases(limit = 400): Promise<StripePurchaseLog[]> {
  await ensureStripeTables();
  const sql = await getSql();
  const cap = Math.max(1, Math.min(1000, limit));
  await sql`
    INSERT INTO stripe_purchase_log (
      id, stripe_ref, kind, session_id, payment_intent, subscription_id,
      customer_email, amount_cents, currency, product_key, product_label, status, created_at
    )
    SELECT
      ${"plog_"} || id,
      session_id,
      'checkout',
      session_id,
      payment_intent,
      subscription_id,
      customer_email,
      amount_cents,
      currency,
      product_key,
      product_label,
      status,
      created_at
    FROM stripe_payments
    ON CONFLICT (stripe_ref) DO NOTHING
  `;
  const rows = (await sql`
    SELECT * FROM stripe_purchase_log
    ORDER BY created_at DESC
    LIMIT ${cap}
  `) as Array<Record<string, unknown>>;
  return rows.map(rowToPurchase);
}

const verifiedSessionCache = new Map<string, number>();
const activateHits = new Map<string, { count: number; resetAt: number }>();

export function assertActivateRate(ip: string | undefined): void {
  const key = ip || "unknown";
  const now = Date.now();
  const row = activateHits.get(key);
  if (!row || row.resetAt < now) {
    activateHits.set(key, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return;
  }
  if (row.count >= 40) {
    throw new Error("Too many activation attempts — try again later");
  }
  row.count += 1;
}

async function notifyStripeBuyer(opts: {
  userId?: string | null;
  sessionId: string;
  title: string;
  body: string;
  href: string;
}): Promise<void> {
  const userId = opts.userId?.trim();
  if (!userId) return;
  try {
    const sql = await getSql();
    const existing = (await sql`
      SELECT id FROM notifications WHERE user_id = ${userId} AND order_id = ${opts.sessionId} LIMIT 1
    `) as Array<{ id: string }>;
    if (existing[0]) return;
    await sql`
      INSERT INTO notifications (id, user_id, title, body, kind, href, order_id)
      VALUES (
        ${uid("ntf")},
        ${userId},
        ${opts.title},
        ${opts.body},
        'order',
        ${opts.href},
        ${opts.sessionId}
      )
    `;
  } catch {
    /* notifications table optional */
  }
}

async function resolveUserIdByEmail(email: string | null | undefined): Promise<string | null> {
  const clean = email?.trim().toLowerCase();
  if (!clean) return null;
  try {
    const sql = await getSql();
    const rows = (await sql`
      SELECT id FROM "user" WHERE lower(email) = ${clean} LIMIT 1
    `) as Array<{ id: string }>;
    return rows[0]?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Unified, idempotent fulfillment for any verified paid Stripe Checkout Session.
 * Called by BOTH `POST /api/stripe/webhook` and `GET /api/activate/session` so
 * whitelisting, Google Drive delivery, receipt proof, and recurring subscription
 * sync always execute reliably regardless of webhook arrival order.
 */
export async function fulfillPaidStripeSession(input: {
  session: StripeSessionLike;
  stripe?: Stripe | null;
  siteOrigin?: string;
}): Promise<{
  payment: StripePayment;
  authCode: string | null;
  issuedKeyId: string | null;
  trackingToken: string | null;
}> {
  const { session, stripe } = input;
  const existing = await getPaymentBySession(session.id);
  const resolved = resolveProductFromStripeSession(session, existing?.productKey);

  // Check linked sale record for authoritative productKey, customerEmail, and userId
  const linkedSale = resolved.saleId ? await getSale(resolved.saleId) : null;

  let productKey = resolved.productKey;
  if (
    linkedSale?.productKey &&
    linkedSale.productKey !== "unknown" &&
    (!productKey || productKey === "unknown" || isBareTierKey(productKey))
  ) {
    productKey = linkedSale.productKey;
  }

  const amountCents =
    session.amount_total ?? existing?.amountCents ?? linkedSale?.amountCents ?? 0;

  const weekly = isWeeklyProctorCheckout({
    productKey,
    amountCents: session.amount_subtotal ?? amountCents,
    mode: session.mode,
  });
  if (weekly) {
    productKey = PROCTOR_WEEKLY_ID;
  }

  const customerEmail = (
    session.customer_details?.email ||
    session.customer_email ||
    (session.customer && typeof session.customer === "object"
      ? session.customer.email
      : null) ||
    linkedSale?.customerEmail ||
    existing?.customerEmail ||
    null
  )
    ?.trim()
    .toLowerCase() || null;

  const userId =
    resolved.userId ||
    linkedSale?.userId ||
    existing?.userId ||
    (await resolveUserIdByEmail(customerEmail));

  const subObj =
    session.subscription && typeof session.subscription === "object"
      ? session.subscription
      : null;
  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : subObj?.id ?? existing?.subscriptionId ?? null;

  let periodEnd: string | null =
    extractPeriodEndFromSubscription(subObj) || existing?.currentPeriodEnd || null;
  let subscriptionStatus: string | null =
    subObj?.status ?? existing?.subscriptionStatus ?? (subscriptionId ? "active" : null);
  let cancelAtPeriodEnd: boolean =
    typeof subObj?.cancel_at_period_end === "boolean"
      ? subObj.cancel_at_period_end
      : existing?.cancelAtPeriodEnd ?? false;
  let billingInterval: "week" | "month" | "year" | null =
    extractIntervalFromSubscription(subObj) ||
    resolved.billingInterval ||
    (existing?.billingInterval === "week" ||
    existing?.billingInterval === "month" ||
    existing?.billingInterval === "year"
      ? existing.billingInterval
      : null);

  // Retrieve live Subscription details if we only received a string ID
  if (subscriptionId && (!periodEnd || !billingInterval) && stripe) {
    try {
      const fullSub = await stripe.subscriptions.retrieve(subscriptionId, {
        expand: ["items.data.price"],
      });
      periodEnd = extractPeriodEndFromSubscription(fullSub) || periodEnd;
      subscriptionStatus = fullSub.status || subscriptionStatus;
      cancelAtPeriodEnd = Boolean(fullSub.cancel_at_period_end);
      billingInterval = extractIntervalFromSubscription(fullSub) || billingInterval;
    } catch {
      /* keep best known values */
    }
  }

  const piObj =
    session.payment_intent && typeof session.payment_intent === "object"
      ? session.payment_intent
      : null;
  const paymentIntent =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : piObj?.id ?? existing?.paymentIntent ?? null;

  let chargeId: string | null =
    typeof piObj?.latest_charge === "string"
      ? piObj.latest_charge
      : piObj?.latest_charge?.id ?? null;
  let receiptUrl: string | null =
    piObj?.latest_charge && typeof piObj.latest_charge === "object"
      ? piObj.latest_charge.receipt_url ?? null
      : null;

  if (!chargeId && paymentIntent && stripe) {
    try {
      const intent = await stripe.paymentIntents.retrieve(paymentIntent, {
        expand: ["latest_charge"],
      });
      const charge = intent.latest_charge;
      chargeId = typeof charge === "string" ? charge : charge?.id ?? null;
      receiptUrl =
        charge && typeof charge === "object"
          ? (charge as { receipt_url?: string | null }).receipt_url ?? null
          : null;
    } catch {
      /* best-effort charge details */
    }
  }

  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id ?? null;
  const invoiceId =
    typeof session.invoice === "string"
      ? session.invoice
      : session.invoice?.id ?? null;

  const finalProductLabel = weekly
    ? "Universal Proctor Weekly (HiddenMac)"
    : resolved.productLabel ||
      linkedSale?.productName ||
      existing?.productLabel ||
      productKey;

  const payment = await upsertPaidSession({
    sessionId: session.id,
    paymentIntent,
    chargeId,
    invoiceId,
    customerId,
    receiptUrl,
    amountCents,
    currency: session.currency ?? "usd",
    productKey,
    productLabel: finalProductLabel,
    customerEmail,
    userId,
    subscriptionId,
    subscriptionStatus,
    cancelAtPeriodEnd,
    currentPeriodEnd: periodEnd,
    billingInterval,
    meta: {
      mode: session.mode,
      subscriptionId,
      subscriptionStatus,
      cancelAtPeriodEnd,
      currentPeriodEnd: periodEnd,
      billingInterval,
      chargeId,
      invoiceId,
      customerId,
      userId,
      metadata: session.metadata,
    },
  });

  await attachSalePayment({
    saleId: resolved.saleId,
    sessionId: session.id,
    productKey: payment.productKey,
    productName: finalProductLabel || payment.productKey,
    paymentIntent: payment.paymentIntent,
    chargeId,
    stripeInvoiceId: invoiceId,
    subscriptionId,
    customerId,
    customerEmail: payment.customerEmail,
    customerName: session.customer_details?.name ?? linkedSale?.customerName ?? null,
    userId,
    geoCountry: session.customer_details?.address?.country ?? null,
    geoRegion: session.customer_details?.address?.state ?? null,
    geoCity: session.customer_details?.address?.city ?? null,
    currency: session.currency ?? "usd",
    paymentMethod:
      session.mode === "subscription" || subscriptionId
        ? "stripe_recurring"
        : "stripe",
    amountCents,
  });

  const [
    { HIDDENMAC_DRIVE_URL, createServiceProject, getProjectBySession, resolveDeliveryAssets },
    { issuePurchaseAuthKey, whitelistCategoryFromProductKey },
    { getProductBilling, recurringAccessUntil },
    { getCatalogPackage },
  ] = await Promise.all([
    import("@/lib/server/delivery"),
    import("@/lib/server/whitelist"),
    import("@/lib/server/payment-links"),
    import("@/lib/server/catalog-sections"),
  ]);

  let authCode: string | null = null;
  let issuedKeyId: string | null = null;
  let trackingToken: string | null = null;

  const cls = classifyProductKey(payment.productKey);
  const bareTier = isBareTierKey(payment.productKey);

  if (cls.flow === "progress") {
    try {
      let project = await getProjectBySession(session.id);
      if (!project) {
        const kind = cls.kind === "internship" ? "internship" : "research";
        const contactVal =
          session.metadata?.contact_info ||
          linkedSale?.contactInfo ||
          customerEmail ||
          "stripe-buyer";
        project = await createServiceProject({
          kind,
          stripeSessionId: session.id,
          contactMethod:
            session.metadata?.contact_info || linkedSale?.contactInfo
              ? "direct"
              : "email",
          contactValue: contactVal,
          title: `${kind === "internship" ? "Internship" : "Research"} · ${
            session.customer_details?.name ||
            linkedSale?.customerName ||
            customerEmail ||
            "buyer"
          }`,
          notes:
            session.metadata?.service_summary ||
            linkedSale?.serviceDetails ||
            undefined,
        });
      }
      trackingToken = project.publicToken;
      await attachServiceToken(session.id, project.publicToken);
      const progressUrl = input.siteOrigin
        ? `${input.siteOrigin}/progress/${project.publicToken}`
        : `/progress/${project.publicToken}`;
      await markSaleDelivered({
        saleId: resolved.saleId,
        sessionId: session.id,
        summary: `Live ${cls.kind === "internship" ? "internship" : "research"} tracking portal created and ready.`,
        trackingToken: project.publicToken,
        deliveredUrl: progressUrl,
      });
      await notifyStripeBuyer({
        userId,
        sessionId: session.id,
        title: `${finalProductLabel} confirmed · tracking portal ready`,
        body: "Your verified payment is confirmed. Open your live progress portal now.",
        href: `/progress/${project.publicToken}`,
      });
    } catch (projErr) {
      console.error(
        "[stripe fulfill] service project failed:",
        projErr instanceof Error ? projErr.message : projErr,
      );
    }
  } else if (!bareTier) {
    try {
      const custom = await getCatalogPackage(payment.productKey);
      const category = weekly
        ? "proctor"
        : custom
          ? custom.sectionId
          : whitelistCategoryFromProductKey(payment.productKey);
      const billing = custom
        ? {
            billingMode: custom.billingMode,
            billingInterval: custom.billingInterval,
          }
        : await getProductBilling(payment.productKey);
      const isRecurring =
        weekly ||
        session.mode === "subscription" ||
        Boolean(subscriptionId) ||
        billing.billingMode === "recurring";
      const interval = billingInterval || billing.billingInterval || (weekly ? "week" : "month");
      const expiresAt = isRecurring
        ? periodEnd || recurringAccessUntil(interval)
        : null;

      const keyName = weekly
        ? "Proctor weekly · auth code"
        : `${category.toUpperCase()}${cls.tier ? ` ${cls.tier}` : ""} · paid auth code`;
      const note = weekly
        ? "Weekly proctor plan. Active while Stripe subscription is paid. Auto-expires if canceled or renewal fails."
        : `Stripe ${isRecurring ? "recurring" : "one-time"} · product ${payment.productKey} · category ${category}`;

      const issued = await issuePurchaseAuthKey({
        productKey: category,
        stripeSessionId: session.id,
        keyName,
        note,
        expiresAt,
        billingMode: isRecurring ? "recurring" : "one_time",
        stripeSubscriptionId: subscriptionId,
      });
      authCode = issued.authCode;
      issuedKeyId = issued.row.id;

      if (issued.created) {
        try {
          await markSerialConsumed(session.id);
        } catch {
          /* consume count is best-effort */
        }
      }

      if (subscriptionId && periodEnd) {
        if (
          subscriptionStatus === "canceled" ||
          subscriptionStatus === "unpaid" ||
          subscriptionStatus === "past_due" ||
          subscriptionStatus === "incomplete_expired"
        ) {
          await endSubscriptionAccess({
            subscriptionId,
            expiresAt: new Date().toISOString(),
            subscriptionStatus,
            cancelAtPeriodEnd: false,
          });
        } else if (cancelAtPeriodEnd) {
          await endSubscriptionAccess({
            subscriptionId,
            expiresAt: periodEnd,
            subscriptionStatus: subscriptionStatus || "active",
            cancelAtPeriodEnd: true,
          });
        } else {
          await renewSubscriptionAccess({
            subscriptionId,
            expiresAt: periodEnd,
            subscriptionStatus: subscriptionStatus || "active",
            cancelAtPeriodEnd: false,
            billingInterval: interval,
          });
        }
      }

      const assets = await resolveDeliveryAssets({
        productKey: payment.productKey,
        exam: cls.exam,
        tier: cls.tier,
        kind: cls.kind,
      });
      const primaryUrl =
        assets[0]?.externalUrl || assets[0]?.fileUrl || HIDDENMAC_DRIVE_URL;
      const deliveredUrl = /^https?:\/\//i.test(primaryUrl)
        ? primaryUrl
        : HIDDENMAC_DRIVE_URL;

      await markSaleDelivered({
        saleId: resolved.saleId,
        sessionId: session.id,
        summary: isRecurring
          ? `Recurring ${interval}ly access activated. Active 48-hex auth code issued and HiddenMac Google Drive download unlocked.`
          : "Active 48-hex auth code issued and HiddenMac Google Drive download unlocked.",
        deliveredUrl,
        issuedKeyId: issued.row.id,
      });

      await notifyStripeBuyer({
        userId,
        sessionId: session.id,
        title: `${finalProductLabel} activated · download & auth code ready`,
        body: "Your auth code is whitelisted and your Google Drive download link is ready on /activate and My Dashboard.",
        href: `/activate?session_id=${encodeURIComponent(session.id)}`,
      });
    } catch (issueErr) {
      console.error(
        "[stripe fulfill] auth key / delivery failed:",
        issueErr instanceof Error ? issueErr.message : issueErr,
      );
    }
  }

  return { payment, authCode, issuedKeyId, trackingToken };
}

export async function ensurePaymentFromStripeApi(
  sessionId: string,
  opts?: { siteOrigin?: string; forceRefresh?: boolean },
): Promise<StripePayment | null> {
  const id = sessionId.trim();
  if (!id) return null;

  const existing = await getPaymentBySession(id);
  if (id.startsWith("cs_sim_")) {
    return existing?.status === "paid" ? existing : null;
  }

  const cachedUntil = verifiedSessionCache.get(id) || 0;
  if (
    !opts?.forceRefresh &&
    existing?.status === "paid" &&
    existing.productKey !== "unknown" &&
    cachedUntil > Date.now()
  ) {
    return existing;
  }

  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secret) {
    return existing?.status === "paid" ? existing : null;
  }

  const StripeCtor = (await import("stripe")).default;
  const stripe = new StripeCtor(secret);
  let session: StripeSessionLike;
  try {
    session = (await stripe.checkout.sessions.retrieve(id, {
      expand: [
        "line_items",
        "line_items.data.price.product",
        "payment_intent.latest_charge",
        "subscription",
      ],
    })) as unknown as StripeSessionLike;
  } catch {
    return existing?.status === "paid" ? existing : null;
  }
  if (!isStripeSessionPaid(session)) {
    return existing?.status === "paid" ? existing : null;
  }

  const { payment } = await fulfillPaidStripeSession({
    session,
    stripe,
    siteOrigin: opts?.siteOrigin,
  });
  verifiedSessionCache.set(session.id, Date.now() + 60 * 1000);
  return payment;
}

export async function markSerialConsumed(
  sessionId: string,
): Promise<StripePayment> {
  await ensureStripeTables();
  const sql = await getSql();
  const pay = await getPaymentBySession(sessionId);
  if (!pay) throw new Error("Payment not found");
  if (pay.consumeCount >= pay.maxSerials) {
    return pay;
  }
  const next = pay.consumeCount + 1;
  const consumed = next >= pay.maxSerials;
  await sql`
    UPDATE stripe_payments SET
      consume_count = ${next},
      consumed = ${consumed},
      updated_at = now()
    WHERE session_id = ${sessionId}
  `;
  const updated = await getPaymentBySession(sessionId);
  if (!updated) throw new Error("Update failed");
  return updated;
}

export async function attachServiceToken(
  sessionId: string,
  token: string,
): Promise<void> {
  await ensureStripeTables();
  const sql = await getSql();
  const pay = await getPaymentBySession(sessionId);
  const nextCount = Math.max(pay?.consumeCount ?? 0, 1);
  await sql`
    UPDATE stripe_payments SET
      service_token = ${token},
      consumed = true,
      consume_count = ${nextCount},
      updated_at = now()
    WHERE session_id = ${sessionId}
  `;
}

export function encryptSerial(plain: string): string {
  const secret =
    process.env.SERIAL_ENCRYPTION_KEY ||
    process.env.BETTER_AUTH_SECRET ||
    "examhub-dev-serial-key-change-me";
  const key = createHash("sha256").update(secret).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `enc:${iv.toString("base64url")}.${tag.toString("base64url")}.${enc.toString("base64url")}`;
}

export function decryptSerial(blob: string): string | null {
  if (!blob.startsWith("enc:")) return null;
  try {
    const secret =
      process.env.SERIAL_ENCRYPTION_KEY ||
      process.env.BETTER_AUTH_SECRET ||
      "examhub-dev-serial-key-change-me";
    const key = createHash("sha256").update(secret).digest();
    const [ivB, tagB, dataB] = blob.slice(4).split(".");
    if (!ivB || !tagB || !dataB) return null;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivB, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tagB, "base64url"));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(dataB, "base64url")),
      decipher.final(),
    ]);
    return dec.toString("utf8");
  } catch {
    return null;
  }
}

async function ensureSubscriptionColumns(): Promise<void> {
  await ensureStripeTables();
  const sql = await getSql();
  for (const col of [
    `ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT`,
    `ALTER TABLE machine_whitelist ADD COLUMN IF NOT EXISTS billing_mode TEXT`,
    `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS subscription_id TEXT`,
    `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS subscription_status TEXT`,
    `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT false`,
    `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS current_period_end TIMESTAMPTZ`,
    `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS billing_interval TEXT`,
    `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS user_id TEXT`,
  ]) {
    try {
      await sql.query(col);
    } catch {
      /* exists */
    }
  }
}

/** Extend whitelist access + update payment subscription metadata on renewal. Blocked keys stay blocked. */
export async function renewSubscriptionAccess(input: {
  subscriptionId: string;
  expiresAt: string;
  subscriptionStatus?: string | null;
  cancelAtPeriodEnd?: boolean;
  billingInterval?: string | null;
}): Promise<void> {
  const sub = input.subscriptionId.trim();
  if (!sub) return;
  await ensureSubscriptionColumns();
  const sql = await getSql();
  const nextStatus = input.subscriptionStatus || "active";
  const nextCancelAtEnd =
    typeof input.cancelAtPeriodEnd === "boolean" ? input.cancelAtPeriodEnd : false;
  await sql`
    UPDATE stripe_payments SET
      subscription_id = ${sub},
      subscription_status = ${nextStatus},
      cancel_at_period_end = ${nextCancelAtEnd},
      current_period_end = ${input.expiresAt}::timestamptz,
      billing_interval = COALESCE(${input.billingInterval ?? null}, billing_interval),
      updated_at = now()
    WHERE subscription_id = ${sub}
  `;
  await sql`
    UPDATE machine_whitelist SET
      expires_at = ${input.expiresAt}::timestamptz,
      status = CASE WHEN status = 'expired' THEN 'active' ELSE status END,
      stripe_subscription_id = ${sub},
      billing_mode = 'recurring',
      updated_at = now()
    WHERE status <> 'blocked'
      AND (
        stripe_subscription_id = ${sub}
        OR stripe_session_id IN (
          SELECT session_id FROM stripe_payments WHERE subscription_id = ${sub}
        )
      )
  `;
}

/** Stop recurring access. A future expiresAt keeps the key active until that moment. */
export async function endSubscriptionAccess(input: {
  subscriptionId: string;
  expiresAt?: string | null;
  subscriptionStatus?: string | null;
  cancelAtPeriodEnd?: boolean;
}): Promise<void> {
  const sub = input.subscriptionId.trim();
  if (!sub) return;
  await ensureSubscriptionColumns();
  const sql = await getSql();
  const ends = input.expiresAt?.trim() || new Date().toISOString();
  const stillOpen = new Date(ends).getTime() > Date.now();
  const nextSubStatus =
    input.subscriptionStatus || (stillOpen ? "active" : "canceled");
  const nextCancelAtEnd =
    typeof input.cancelAtPeriodEnd === "boolean"
      ? input.cancelAtPeriodEnd
      : stillOpen;

  await sql`
    UPDATE stripe_payments SET
      subscription_status = ${nextSubStatus},
      cancel_at_period_end = ${nextCancelAtEnd},
      current_period_end = ${ends}::timestamptz,
      updated_at = now()
    WHERE subscription_id = ${sub}
  `;

  await sql`
    UPDATE machine_whitelist SET
      expires_at = ${ends}::timestamptz,
      status = CASE
        WHEN ${stillOpen} THEN status
        WHEN status = 'blocked' THEN status
        ELSE 'expired'
      END,
      stripe_subscription_id = COALESCE(stripe_subscription_id, ${sub}),
      billing_mode = 'recurring',
      updated_at = now()
    WHERE status <> 'blocked'
      AND (
        stripe_subscription_id = ${sub}
        OR stripe_session_id IN (
          SELECT session_id FROM stripe_payments WHERE subscription_id = ${sub}
        )
      )
  `;
}

const WEEKLY_PROCTOR_CENTS_MIN = 1500;
const WEEKLY_PROCTOR_CENTS_MAX = 2500;

/** The $17.99/week proctor plan, with or without a client reference. Never matches bundles. */
export function isWeeklyProctorCheckout(input: {
  productKey?: string | null;
  amountCents?: number | null;
  mode?: string | null;
}): boolean {
  const key = (input.productKey || "").trim().toLowerCase();
  if (key.startsWith("bundle") || key.includes("bundle")) return false;
  if (
    key === PROCTOR_WEEKLY_ID ||
    key === "proctor" ||
    key.startsWith("proctor-")
  ) {
    return true;
  }
  if (
    (key.includes("lockdown") || key.includes("honorlock")) &&
    (input.mode === "subscription" ||
      ((input.amountCents ?? -1) >= WEEKLY_PROCTOR_CENTS_MIN &&
        (input.amountCents ?? -1) <= WEEKLY_PROCTOR_CENTS_MAX))
  ) {
    return true;
  }
  const cents = input.amountCents ?? -1;
  if (
    input.mode === "subscription" &&
    cents >= WEEKLY_PROCTOR_CENTS_MIN &&
    cents <= WEEKLY_PROCTOR_CENTS_MAX &&
    (!key || key === "unknown")
  ) {
    return true;
  }
  return false;
}

/**
 * Paid weekly proctor checkout → one active auth code on the whitelist.
 * Later invoices extend it. A missed payment or a finished cancel expires it.
 */
export async function grantWeeklyProctorAccess(input: {
  sessionId: string;
  subscriptionId?: string | null;
  expiresAt?: string | null;
}): Promise<{ rowId: string; authCode: string; created: boolean } | null> {
  const sessionId = input.sessionId.trim();
  if (!sessionId) return null;
  const { issuePurchaseAuthKey } = await import("@/lib/server/whitelist");
  const expiresAt =
    input.expiresAt ||
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const issued = await issuePurchaseAuthKey({
    productKey: "proctor",
    stripeSessionId: sessionId,
    keyName: "Proctor weekly · auth code",
    note: "Weekly proctor plan. Active while Stripe week is paid. Expires when canceled period ends or renewal fails.",
    expiresAt,
    billingMode: "recurring",
    stripeSubscriptionId: input.subscriptionId ?? null,
  });
  return { rowId: issued.row.id, authCode: issued.authCode, created: issued.created };
}

export async function paymentForSubscription(
  subscriptionId: string,
): Promise<StripePayment | null> {
  const sub = subscriptionId.trim();
  if (!sub) return null;
  await ensureSubscriptionColumns();
  const sql = await getSql();
  const rows = (await sql`
    SELECT * FROM stripe_payments
    WHERE subscription_id = ${sub}
    ORDER BY created_at DESC
    LIMIT 1
  `) as Array<Record<string, unknown>>;
  return rows[0] ? rowToPayment(rows[0]) : null;
}

/**
 * Ensures a Stripe subscription has a persisted stripe_payments + active whitelist auth key
 * even when `invoice.paid` arrives out of order before `checkout.session.completed`,
 * or when discovered via customer Stripe sync.
 */
export async function ensureSubscriptionRecordFromStripe(input: {
  subscriptionId: string;
  stripe?: Stripe | null;
  customerEmail?: string | null;
  userId?: string | null;
  productKey?: string | null;
  productLabel?: string | null;
  amountCents?: number | null;
  currency?: string | null;
  periodEnd?: string | null;
  subscriptionStatus?: string | null;
  cancelAtPeriodEnd?: boolean;
  billingInterval?: "week" | "month" | "year" | null;
}): Promise<StripePayment | null> {
  const subId = input.subscriptionId.trim();
  if (!subId) return null;

  let existing = await paymentForSubscription(subId);
  type RetrievedSubData = {
    status?: string | null;
    cancel_at_period_end?: boolean | null;
    metadata?: Record<string, string> | null;
    customer?: string | { id?: string; email?: string | null } | null;
    items?: {
      data?: Array<{
        current_period_end?: number | null;
        price?: {
          unit_amount?: number | null;
          currency?: string | null;
          nickname?: string | null;
          recurring?: { interval?: string | null } | null;
          metadata?: Record<string, string> | null;
          product?: string | { name?: string | null; metadata?: Record<string, string> | null } | null;
        } | null;
      }>;
    } | null;
  };
  let subData: RetrievedSubData | null = null;

  if (input.stripe && !subId.startsWith("sub_sim_")) {
    try {
      subData = (await input.stripe.subscriptions.retrieve(subId, {
        expand: ["customer", "items.data.price.product"],
      })) as unknown as RetrievedSubData;
    } catch {
      subData = null;
    }
  }

  const firstItem = subData?.items?.data?.[0];
  const prodObj =
    firstItem?.price?.product && typeof firstItem.price.product === "object"
      ? firstItem.price.product
      : null;

  const periodEnd =
    extractPeriodEndFromSubscription(subData) ||
    input.periodEnd ||
    existing?.currentPeriodEnd ||
    null;
  const subscriptionStatus =
    subData?.status || input.subscriptionStatus || existing?.subscriptionStatus || "active";
  const cancelAtPeriodEnd =
    typeof subData?.cancel_at_period_end === "boolean"
      ? subData.cancel_at_period_end
      : typeof input.cancelAtPeriodEnd === "boolean"
        ? input.cancelAtPeriodEnd
        : existing?.cancelAtPeriodEnd ?? false;
  const billingInterval =
    extractIntervalFromSubscription(subData) ||
    input.billingInterval ||
    (existing?.billingInterval as "week" | "month" | "year" | null) ||
    "week";

  const customerEmail = (
    (subData?.customer && typeof subData.customer === "object"
      ? subData.customer.email
      : null) ||
    subData?.metadata?.user_email ||
    input.customerEmail ||
    existing?.customerEmail ||
    null
  )
    ?.trim()
    .toLowerCase() || null;

  const customerId =
    typeof subData?.customer === "string"
      ? subData.customer
      : subData?.customer?.id ?? null;

  const userId =
    subData?.metadata?.user_id?.trim() ||
    input.userId ||
    existing?.userId ||
    (await resolveUserIdByEmail(customerEmail));

  const amountCents =
    firstItem?.price?.unit_amount ?? input.amountCents ?? existing?.amountCents ?? 0;
  const currency = firstItem?.price?.currency ?? input.currency ?? existing?.currency ?? "usd";

  let productKey =
    existing?.productKey && existing.productKey !== "unknown"
      ? existing.productKey
      : subData?.metadata?.product_key?.trim() ||
        firstItem?.price?.metadata?.product_key?.trim() ||
        prodObj?.metadata?.product_key?.trim() ||
        input.productKey?.trim() ||
        inferProductKeyFromText(
          [prodObj?.name, firstItem?.price?.nickname].filter(Boolean).join(" "),
        ) ||
        productKeyFromAmount(amountCents, "subscription");

  if (
    isWeeklyProctorCheckout({
      productKey,
      amountCents,
      mode: "subscription",
    })
  ) {
    productKey = PROCTOR_WEEKLY_ID;
  }

  const productLabel =
    subData?.metadata?.product_label?.trim() ||
    prodObj?.name ||
    firstItem?.price?.nickname ||
    input.productLabel ||
    existing?.productLabel ||
    (productKey === PROCTOR_WEEKLY_ID
      ? "Universal Proctor Weekly (HiddenMac)"
      : productKey);

  const syntheticSessionId = existing?.sessionId || `sub_session_${subId}`;
  const isLiveStatus =
    subscriptionStatus === "active" || subscriptionStatus === "trialing";

  existing = await upsertPaidSession({
    sessionId: syntheticSessionId,
    amountCents,
    currency,
    productKey,
    productLabel,
    customerEmail,
    userId,
    customerId,
    subscriptionId: subId,
    subscriptionStatus,
    cancelAtPeriodEnd,
    currentPeriodEnd: periodEnd,
    billingInterval,
  });

  await attachSalePayment({
    saleId: subData?.metadata?.sale_id?.trim() || null,
    sessionId: existing.sessionId,
    productKey: existing.productKey,
    productName: productLabel || existing.productKey,
    subscriptionId: subId,
    customerId,
    customerEmail,
    userId,
    currency,
    paymentMethod: "stripe_recurring",
    amountCents,
  });

  const [
    { HIDDENMAC_DRIVE_URL },
    { issuePurchaseAuthKey, whitelistCategoryFromProductKey },
    { recurringAccessUntil },
  ] = await Promise.all([
    import("@/lib/server/delivery"),
    import("@/lib/server/whitelist"),
    import("@/lib/server/payment-links"),
  ]);

  const category = whitelistCategoryFromProductKey(existing.productKey);
  const expiresAt = periodEnd || recurringAccessUntil(billingInterval);

  if (isLiveStatus) {
    const issued = await issuePurchaseAuthKey({
      productKey: category,
      stripeSessionId: existing.sessionId,
      keyName: `${category.toUpperCase()} ${billingInterval}ly · auth code`,
      note: `Stripe subscription ${subId} (${billingInterval}ly)`,
      expiresAt,
      billingMode: "recurring",
      stripeSubscriptionId: subId,
    });
    if (cancelAtPeriodEnd && periodEnd) {
      await endSubscriptionAccess({
        subscriptionId: subId,
        expiresAt: periodEnd,
        subscriptionStatus,
        cancelAtPeriodEnd: true,
      });
    } else {
      await renewSubscriptionAccess({
        subscriptionId: subId,
        expiresAt,
        subscriptionStatus,
        cancelAtPeriodEnd: false,
        billingInterval,
      });
    }
    await markSaleDelivered({
      saleId: subData?.metadata?.sale_id?.trim() || null,
      sessionId: existing.sessionId,
      summary: `Recurring ${billingInterval}ly access active. Auth key issued and HiddenMac Google Drive download unlocked.`,
      deliveredUrl: HIDDENMAC_DRIVE_URL,
      issuedKeyId: issued.row.id,
    });
  } else {
    await endSubscriptionAccess({
      subscriptionId: subId,
      expiresAt: periodEnd && new Date(periodEnd).getTime() > Date.now()
        ? periodEnd
        : new Date().toISOString(),
      subscriptionStatus,
      cancelAtPeriodEnd,
    });
  }

  return (await paymentForSubscription(subId)) ?? existing;
}

export type AccountDeliveryItem = {
  label: string;
  fileUrl: string | null;
  message: string | null;
  steps: string | null;
  instructions: string | null;
  fileName: string | null;
  os: string | null;
};

export type AccountPurchase = {
  sessionId: string;
  productKey: string;
  productLabel: string | null;
  amountCents: number;
  currency: string;
  createdAt: string | null;
  isRecurring: boolean;
  subscriptionId: string | null;
  subscriptionStatus: string | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  billingInterval: string | null;
  authCode: string | null;
  machineStatus: string | null;
  expiresAt: string | null;
  billingMode: string | null;
  whitelistCategory: string | null;
  saleId: string | null;
  invoiceNumber: string | null;
  trackingToken: string | null;
  delivery: AccountDeliveryItem[];
  driveUrl: string | null;
};

export type AccountSubscription = {
  subscriptionId: string;
  sessionId: string;
  productKey: string;
  productLabel: string | null;
  amountCents: number;
  currency: string;
  billingInterval: string;
  subscriptionStatus: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  machineStatus: string | null;
  expiresAt: string | null;
  billingMode: string | null;
  authCode: string | null;
  whitelistCategory: string | null;
  saleId: string | null;
  invoiceNumber: string | null;
  delivery: AccountDeliveryItem[];
  driveUrl: string | null;
};

const userStripeSyncCache = new Map<string, number>();

/**
 * Best-effort sync with live Stripe API for a signed-in buyer:
 * - Discovers subscriptions on Stripe customers matching this email (covers direct Payment Links / missed webhooks)
 * - Refreshes live subscription status, cancel_at_period_end, and current_period_end for existing subscriptions
 */
export async function syncStripeForUser(input: {
  userId?: string | null;
  email: string;
  force?: boolean;
}): Promise<void> {
  const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!apiKey) return;
  const email = input.email.trim().toLowerCase();
  if (!email) return;

  const cacheKey = `${input.userId || ""}:${email}`;
  const until = userStripeSyncCache.get(cacheKey) || 0;
  if (!input.force && until > Date.now()) return;
  userStripeSyncCache.set(cacheKey, Date.now() + 20 * 1000);

  try {
    const StripeCtor = (await import("stripe")).default;
    const stripe = new StripeCtor(apiKey);
    const seenSubs = new Set<string>();

    // 1. Discover any Stripe customers with this email & sync their subscriptions
    const customers = await stripe.customers.list({ email, limit: 5 });
    for (const cust of customers.data) {
      if (!cust.id) continue;
      const subs = await stripe.subscriptions.list({
        customer: cust.id,
        status: "all",
        limit: 20,
      });
      for (const sub of subs.data) {
        if (!sub.id || seenSubs.has(sub.id)) continue;
        seenSubs.add(sub.id);
        await ensureSubscriptionRecordFromStripe({
          subscriptionId: sub.id,
          stripe,
          customerEmail: email,
          userId: input.userId ?? null,
        });
      }
    }

    // 2. Refresh any DB-tracked subscriptions belonging to this user (even if Stripe used another email)
    await ensureSubscriptionColumns();
    const sql = await getSql();
    const rows = (await sql`
      SELECT DISTINCT p.subscription_id
      FROM stripe_payments p
      LEFT JOIN sale_records s ON s.session_id = p.session_id
      WHERE p.subscription_id IS NOT NULL
        AND p.subscription_id NOT LIKE 'sub_sim_%'
        AND (
          lower(COALESCE(p.customer_email, '')) = ${email}
          OR lower(COALESCE(s.customer_email, '')) = ${email}
          OR (${input.userId ?? null}::text IS NOT NULL AND (p.user_id = ${input.userId ?? null} OR s.user_id = ${input.userId ?? null}))
        )
      LIMIT 20
    `) as Array<{ subscription_id: string | null }>;

    for (const row of rows) {
      const subId = row.subscription_id?.trim();
      if (!subId || seenSubs.has(subId)) continue;
      seenSubs.add(subId);
      await ensureSubscriptionRecordFromStripe({
        subscriptionId: subId,
        stripe,
        customerEmail: email,
        userId: input.userId ?? null,
      });
    }
  } catch (err) {
    console.error(
      "[stripe sync user]",
      err instanceof Error ? err.message : err,
    );
  }
}

export async function listPurchasesForUser(input: {
  userId?: string | null;
  email: string;
  syncStripe?: boolean;
}): Promise<AccountPurchase[]> {
  const normalized = input.email.trim().toLowerCase();
  const userId = input.userId?.trim() || null;
  if (!normalized && !userId) return [];

  await ensureSubscriptionColumns();
  const { ensureSaleTables } = await import("@/lib/server/sale-records");
  await ensureSaleTables();

  if (input.syncStripe !== false && normalized) {
    await syncStripeForUser({ userId, email: normalized });
  }

  const [
    { expireLapsedMachines, issuePurchaseAuthKey, whitelistCategoryFromProductKey },
    { HIDDENMAC_DRIVE_URL, resolveDeliveryAssets },
    { buyerFileUrl },
  ] = await Promise.all([
    import("@/lib/server/whitelist"),
    import("@/lib/server/delivery"),
    import("@/lib/server/delivery-grant"),
  ]);

  await expireLapsedMachines();
  const sql = await getSql();

  const rows = (await sql`
    SELECT
      p.session_id,
      p.product_key,
      p.product_label,
      p.amount_cents,
      p.currency,
      p.status,
      p.service_token,
      p.subscription_id,
      p.subscription_status,
      p.cancel_at_period_end,
      p.current_period_end,
      p.billing_interval,
      p.created_at,
      m.id AS machine_id,
      m.status AS machine_status,
      m.expires_at AS machine_expires_at,
      m.session_token AS auth_code,
      m.billing_mode,
      m.product_key AS whitelist_category,
      s.id AS sale_id,
      s.invoice_number,
      s.tracking_token
    FROM stripe_payments p
    LEFT JOIN sale_records s ON s.session_id = p.session_id
    LEFT JOIN machine_whitelist m
      ON (p.subscription_id IS NOT NULL AND m.stripe_subscription_id = p.subscription_id)
      OR m.stripe_session_id = p.session_id
    WHERE p.status = 'paid'
      AND (
        (${normalized} <> '' AND (lower(COALESCE(p.customer_email, '')) = ${normalized} OR lower(COALESCE(s.customer_email, '')) = ${normalized}))
        OR (${userId}::text IS NOT NULL AND (p.user_id = ${userId} OR s.user_id = ${userId}))
      )
    ORDER BY p.created_at DESC
    LIMIT 50
  `) as Array<Record<string, unknown>>;

  const seen = new Set<string>();
  const out: AccountPurchase[] = [];

  for (const row of rows) {
    const sessionId = String(row.session_id || "");
    if (!sessionId || seen.has(sessionId)) continue;
    seen.add(sessionId);

    const productKey = String(row.product_key || "unknown");
    const cls = classifyProductKey(productKey);
    const subscriptionId = (row.subscription_id as string) ?? null;
    const isRecurring =
      Boolean(subscriptionId) || String(row.billing_mode || "") === "recurring";
    let authCode: string | null = (row.auth_code as string | null) ?? null;
    let machineStatus: string | null = (row.machine_status as string | null) ?? null;
    let expiresAt: string | null =
      isoOrNull(row.machine_expires_at) || isoOrNull(row.current_period_end);
    let whitelistCategory: string | null =
      (row.whitelist_category as string | null) ?? null;

    // Self-heal: if a paid software purchase somehow never issued its auth key yet, issue it now
    if (
      cls.flow !== "progress" &&
      !isBareTierKey(productKey) &&
      !authCode &&
      machineStatus !== "blocked" &&
      String(row.subscription_status || "active") !== "canceled"
    ) {
      try {
        const cat = whitelistCategoryFromProductKey(productKey);
        const issued = await issuePurchaseAuthKey({
          productKey: cat,
          stripeSessionId: sessionId,
          keyName: `${cat.toUpperCase()} · paid auth code`,
          note: `Auto-provisioned on account load · ${productKey}`,
          expiresAt: isRecurring ? expiresAt : null,
          billingMode: isRecurring ? "recurring" : "one_time",
          stripeSubscriptionId: subscriptionId,
        });
        authCode = issued.authCode;
        machineStatus = issued.row.status;
        expiresAt = issued.row.expiresAt;
        whitelistCategory = issued.row.productKey;
      } catch {
        /* non-fatal */
      }
    }

    let delivery: AccountDeliveryItem[] = [];
    let driveUrl: string | null = null;
    if (cls.flow !== "progress") {
      const assets = await resolveDeliveryAssets({
        productKey,
        exam: cls.exam,
        tier: cls.tier,
        kind: cls.kind,
      });
      delivery = assets.map((a) => ({
        label: a.label,
        fileUrl: buyerFileUrl(a),
        message: a.message,
        steps: a.steps,
        instructions: a.instructions,
        fileName: a.fileName,
        os: a.os,
      }));
      driveUrl = delivery[0]?.fileUrl || HIDDENMAC_DRIVE_URL;
    }

    out.push({
      sessionId,
      productKey,
      productLabel: (row.product_label as string) ?? null,
      amountCents: Number(row.amount_cents ?? 0),
      currency: String(row.currency ?? "usd"),
      createdAt: isoOrNull(row.created_at),
      isRecurring,
      subscriptionId,
      subscriptionStatus: (row.subscription_status as string) ?? (subscriptionId ? "active" : null),
      cancelAtPeriodEnd:
        row.cancel_at_period_end === true || row.cancel_at_period_end === "true",
      currentPeriodEnd: isoOrNull(row.current_period_end) || expiresAt,
      billingInterval:
        (row.billing_interval as string) ||
        (productKey === PROCTOR_WEEKLY_ID ? "week" : isRecurring ? "month" : null),
      authCode,
      machineStatus,
      expiresAt,
      billingMode: (row.billing_mode as string) || (isRecurring ? "recurring" : "one_time"),
      whitelistCategory,
      saleId: (row.sale_id as string) ?? null,
      invoiceNumber: (row.invoice_number as string) ?? null,
      trackingToken:
        (row.tracking_token as string) || (row.service_token as string) || null,
      delivery,
      driveUrl,
    });
  }

  return out;
}

export async function listSubscriptionsForUser(input: {
  userId?: string | null;
  email: string;
  syncStripe?: boolean;
}): Promise<AccountSubscription[]> {
  const purchases = await listPurchasesForUser(input);
  const seen = new Set<string>();
  const subs: AccountSubscription[] = [];
  for (const p of purchases) {
    if (!p.subscriptionId || seen.has(p.subscriptionId)) continue;
    seen.add(p.subscriptionId);
    subs.push({
      subscriptionId: p.subscriptionId,
      sessionId: p.sessionId,
      productKey: p.productKey,
      productLabel: p.productLabel,
      amountCents: p.amountCents,
      currency: p.currency,
      billingInterval: p.billingInterval || (p.productKey === PROCTOR_WEEKLY_ID ? "week" : "month"),
      subscriptionStatus: p.subscriptionStatus || (p.machineStatus === "expired" ? "canceled" : "active"),
      cancelAtPeriodEnd: p.cancelAtPeriodEnd,
      currentPeriodEnd: p.currentPeriodEnd || p.expiresAt,
      machineStatus: p.machineStatus,
      expiresAt: p.expiresAt,
      billingMode: p.billingMode,
      authCode: p.authCode,
      whitelistCategory: p.whitelistCategory,
      saleId: p.saleId,
      invoiceNumber: p.invoiceNumber,
      delivery: p.delivery,
      driveUrl: p.driveUrl,
    });
  }
  return subs;
}

export async function listSubscriptionsForEmail(
  email: string,
): Promise<AccountSubscription[]> {
  return listSubscriptionsForUser({ email });
}

/** Stop renewal at end of paid billing period. Key remains active until that date, then auto-expires. */
export async function cancelSubscriptionAtPeriodEnd(input: {
  userId?: string | null;
  email: string;
  subscriptionId: string;
}): Promise<{
  expiresAt: string | null;
  status: string;
  cancelAtPeriodEnd: boolean;
}> {
  const owned = await listSubscriptionsForUser({
    userId: input.userId,
    email: input.email,
    syncStripe: false,
  });
  let match = owned.find((row) => row.subscriptionId === input.subscriptionId);
  if (!match) {
    const synced = await listSubscriptionsForUser({
      userId: input.userId,
      email: input.email,
      syncStripe: true,
    });
    match = synced.find((row) => row.subscriptionId === input.subscriptionId);
  }
  if (!match) throw new Error("Subscription not found on this account");

  if (input.subscriptionId.startsWith("sub_sim_")) {
    const expiresAt =
      match.currentPeriodEnd ||
      match.expiresAt ||
      new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await endSubscriptionAccess({
      subscriptionId: input.subscriptionId,
      expiresAt,
      subscriptionStatus: "active",
      cancelAtPeriodEnd: true,
    });
    return { expiresAt, status: "active", cancelAtPeriodEnd: true };
  }

  const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!apiKey) throw new Error("Stripe is not configured on the server");
  const StripeCtor = (await import("stripe")).default;
  const stripe = new StripeCtor(apiKey);

  // Check current state first so already-canceled subscriptions don't throw a raw Stripe error
  const current = await stripe.subscriptions.retrieve(input.subscriptionId, {
    expand: ["items.data.price"],
  });
  if (current.status === "canceled" || current.status === "incomplete_expired") {
    const now = new Date().toISOString();
    await endSubscriptionAccess({
      subscriptionId: input.subscriptionId,
      expiresAt: now,
      subscriptionStatus: current.status,
      cancelAtPeriodEnd: false,
    });
    return { expiresAt: now, status: current.status, cancelAtPeriodEnd: false };
  }

  const updated = await stripe.subscriptions.update(input.subscriptionId, {
    cancel_at_period_end: true,
  });
  const expiresAt =
    extractPeriodEndFromSubscription(updated) ||
    extractPeriodEndFromSubscription(current) ||
    match.currentPeriodEnd ||
    match.expiresAt;

  await endSubscriptionAccess({
    subscriptionId: input.subscriptionId,
    expiresAt: expiresAt || new Date().toISOString(),
    subscriptionStatus: updated.status,
    cancelAtPeriodEnd: true,
  });
  return {
    expiresAt,
    status: updated.status,
    cancelAtPeriodEnd: Boolean(updated.cancel_at_period_end),
  };
}

/** Cancel subscription immediately in Stripe and immediately expire its whitelist auth key. */
export async function cancelSubscriptionImmediately(input: {
  userId?: string | null;
  email: string;
  subscriptionId: string;
}): Promise<{ expiresAt: string; status: string; cancelAtPeriodEnd: false }> {
  const owned = await listSubscriptionsForUser({
    userId: input.userId,
    email: input.email,
    syncStripe: false,
  });
  const match = owned.find((row) => row.subscriptionId === input.subscriptionId);
  if (!match) throw new Error("Subscription not found on this account");

  const now = new Date().toISOString();
  if (input.subscriptionId.startsWith("sub_sim_")) {
    await endSubscriptionAccess({
      subscriptionId: input.subscriptionId,
      expiresAt: now,
      subscriptionStatus: "canceled",
      cancelAtPeriodEnd: false,
    });
    return { expiresAt: now, status: "canceled", cancelAtPeriodEnd: false };
  }

  const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!apiKey) throw new Error("Stripe is not configured on the server");
  const StripeCtor = (await import("stripe")).default;
  const stripe = new StripeCtor(apiKey);

  const current = await stripe.subscriptions.retrieve(input.subscriptionId);
  if (current.status !== "canceled") {
    await stripe.subscriptions.cancel(input.subscriptionId);
  }
  await endSubscriptionAccess({
    subscriptionId: input.subscriptionId,
    expiresAt: now,
    subscriptionStatus: "canceled",
    cancelAtPeriodEnd: false,
  });
  return { expiresAt: now, status: "canceled", cancelAtPeriodEnd: false };
}

/** Undo a pending end-of-period cancellation so renewal resumes seamlessly. */
export async function resumeSubscription(input: {
  userId?: string | null;
  email: string;
  subscriptionId: string;
}): Promise<{
  expiresAt: string | null;
  status: string;
  cancelAtPeriodEnd: boolean;
}> {
  const owned = await listSubscriptionsForUser({
    userId: input.userId,
    email: input.email,
    syncStripe: false,
  });
  const match = owned.find((row) => row.subscriptionId === input.subscriptionId);
  if (!match) throw new Error("Subscription not found on this account");

  if (input.subscriptionId.startsWith("sub_sim_")) {
    const expiresAt =
      match.currentPeriodEnd ||
      match.expiresAt ||
      new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await renewSubscriptionAccess({
      subscriptionId: input.subscriptionId,
      expiresAt,
      subscriptionStatus: "active",
      cancelAtPeriodEnd: false,
    });
    return { expiresAt, status: "active", cancelAtPeriodEnd: false };
  }

  const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!apiKey) throw new Error("Stripe is not configured on the server");
  const StripeCtor = (await import("stripe")).default;
  const stripe = new StripeCtor(apiKey);

  const updated = await stripe.subscriptions.update(input.subscriptionId, {
    cancel_at_period_end: false,
  });
  const expiresAt =
    extractPeriodEndFromSubscription(updated) ||
    match.currentPeriodEnd ||
    match.expiresAt;
  if (expiresAt) {
    await renewSubscriptionAccess({
      subscriptionId: input.subscriptionId,
      expiresAt,
      subscriptionStatus: updated.status,
      cancelAtPeriodEnd: false,
      billingInterval: extractIntervalFromSubscription(updated),
    });
  }
  return {
    expiresAt,
    status: updated.status,
    cancelAtPeriodEnd: Boolean(updated.cancel_at_period_end),
  };
}

/** Optional Stripe Customer Billing Portal link for invoices, payment method updates, and cancellation. */
export async function createBillingPortalUrl(input: {
  email: string;
  returnUrl: string;
}): Promise<string> {
  const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!apiKey) throw new Error("Stripe is not configured on the server");
  const email = input.email.trim().toLowerCase();
  if (!email) throw new Error("Account email required");
  const StripeCtor = (await import("stripe")).default;
  const stripe = new StripeCtor(apiKey);
  const customers = await stripe.customers.list({ email, limit: 1 });
  const customerId = customers.data[0]?.id;
  if (!customerId) {
    throw new Error("No Stripe billing profile found for this email yet");
  }
  const portal = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: input.returnUrl,
  });
  return portal.url;
}

export function publicSiteOrigin(request?: Request): string {
  if (process.env.BETTER_AUTH_URL) {
    return process.env.BETTER_AUTH_URL.replace(/\/+$/, "");
  }
  if (request) {
    const u = new URL(request.url);
    return u.origin;
  }
  return "https://examhub.shop";
}
