/**
 * Stripe payment records + product mapping for post-purchase activation.
 */
import { createHash, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";
import { attachSalePayment, splitClientRef } from "@/lib/server/sale-records";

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
  status: string;
  consumed: boolean;
  consumeCount: number;
  maxSerials: number;
  serviceToken: string | null;
  metaJson: string | null;
  subscriptionId: string | null;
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
  status TEXT NOT NULL DEFAULT 'paid',
  consumed BOOLEAN NOT NULL DEFAULT false,
  consume_count INTEGER NOT NULL DEFAULT 0,
  max_serials INTEGER NOT NULL DEFAULT 2,
  service_token TEXT,
  meta_json TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`);
    await sql.query(
      `CREATE INDEX IF NOT EXISTS stripe_payments_product_idx ON stripe_payments (product_key)`,
    );
    try {
      await sql.query(
        `ALTER TABLE stripe_payments ADD COLUMN IF NOT EXISTS subscription_id TEXT`,
      );
    } catch {
      try {
        await sql.query(
          `ALTER TABLE stripe_payments ADD COLUMN subscription_id TEXT`,
        );
      } catch {
        /* exists */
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

export function productKeyFromAmount(
  cents: number,
  mode?: string | null,
): string {
  if (mode === "subscription" && cents >= 1500 && cents <= 2500) {
    return "proctor-universal-proctor-bypass";
  }
  if (cents >= 1600 && cents <= 1999) return "proctor-universal-proctor-bypass";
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
  if (/\bproctor|lockdown|honorlock|proctorio|examplify|respondus|safe exam\b/.test(s)) {
    return "proctor-universal-proctor-bypass";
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
  if (/\bbundle\b/.test(s)) return "bundle";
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
  payment_intent?: string | { id?: string; latest_charge?: string | { id?: string; receipt_url?: string | null } | null } | null;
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
  subscription?: string | { id?: string } | null;
  customer?: string | { id?: string } | null;
  invoice?: string | { id?: string } | null;
  line_items?: {
    data?: Array<{
      description?: string | null;
      price?: {
        nickname?: string | null;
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
): { productKey: string; productLabel: string | null; saleId: string | null } {
  const refRaw = session.client_reference_id?.trim() || "";
  const parsed = splitClientRef(refRaw);
  const metaKey =
    session.metadata?.product_key?.trim() ||
    session.metadata?.productKey?.trim() ||
    session.metadata?.product?.trim() ||
    "";

  let lineKey: string | null = null;
  let lineLabel: string | null = null;
  for (const item of session.line_items?.data ?? []) {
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
    productKey = "proctor-universal-proctor-bypass";
  }

  if ((!productKey || productKey === "unknown") && fallbackKey && fallbackKey !== "unknown") {
    productKey = fallbackKey;
  }

  const productLabel =
    session.metadata?.product_label?.trim() ||
    lineLabel ||
    (productKey === "proctor-universal-proctor-bypass" ? "Proctor weekly" : null);

  return {
    productKey: productKey || "unknown",
    productLabel,
    saleId: parsed.saleId,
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
  // Bare tier (amount fallback / shared Payment Link without exam prefix).
  // Exam family must come from client_reference_id (`sat-pro`) or /activate exam pick.
  if (k === "premium" || k === "pro" || k === "standard") {
    return {
      kind: "unknown",
      tier: k as "standard" | "pro" | "premium",
      flow: "os_serial",
    };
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
  if (k.includes("bundle")) {
    return { kind: "bundle", flow: "os_serial" };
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
    status: String(r.status ?? "paid"),
    consumed: Boolean(r.consumed),
    consumeCount: Number(r.consume_count ?? 0),
    maxSerials: Number(r.max_serials ?? 2),
    serviceToken: (r.service_token as string) ?? null,
    metaJson: (r.meta_json as string) ?? null,
    subscriptionId: (r.subscription_id as string) ?? null,
    createdAt: r.created_at
      ? new Date(r.created_at as string).toISOString()
      : undefined,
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
  subscriptionId?: string | null;
  chargeId?: string | null;
  customerId?: string | null;
  invoiceId?: string | null;
  receiptUrl?: string | null;
  meta?: Record<string, unknown>;
}): Promise<StripePayment> {
  await ensureStripeTables();
  const sql = await getSql();
  const productKey =
    input.productKey?.trim() ||
    productKeyFromAmount(input.amountCents) ||
    "unknown";
  const maxSerials =
    productKey === "research" || productKey === "internship" ? 1 : 2;

  const existing = (await sql`
    SELECT * FROM stripe_payments WHERE session_id = ${input.sessionId} LIMIT 1
  `) as Array<Record<string, unknown>>;

  if (existing[0]) {
    await sql`
      UPDATE stripe_payments SET
        payment_intent = COALESCE(${input.paymentIntent ?? null}, payment_intent),
        amount_cents = ${input.amountCents},
        currency = ${input.currency ?? "usd"},
        product_key = ${productKey},
        product_label = COALESCE(${input.productLabel ?? null}, product_label),
        customer_email = COALESCE(${input.customerEmail ?? null}, customer_email),
        subscription_id = COALESCE(${input.subscriptionId ?? null}, subscription_id),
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
      amountCents: input.amountCents,
      currency: input.currency ?? "usd",
      productKey: payment.productKey,
      productLabel: input.productLabel ?? payment.productLabel,
      receiptUrl: input.receiptUrl,
    });
    return payment;
  }

  const id = uid("pay");
  await sql`
    INSERT INTO stripe_payments (
      id, session_id, payment_intent, amount_cents, currency,
      product_key, product_label, customer_email, status,
      consumed, consume_count, max_serials, meta_json, subscription_id
    ) VALUES (
      ${id}, ${input.sessionId}, ${input.paymentIntent ?? null},
      ${input.amountCents}, ${input.currency ?? "usd"},
      ${productKey}, ${input.productLabel ?? null},
      ${input.customerEmail ?? null}, 'paid',
      false, 0, ${maxSerials},
      ${input.meta ? JSON.stringify(input.meta) : null},
      ${input.subscriptionId ?? null}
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
    createdAt: r.created_at
      ? new Date(r.created_at as string).toISOString()
      : undefined,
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

export async function ensurePaymentFromStripeApi(
  sessionId: string,
): Promise<StripePayment | null> {
  const id = sessionId.trim();
  if (!id) return null;

  // Always check persisted DB state first: covers simulated sessions (`cs_sim_*`)
  // and webhook-recorded paid sessions even if Stripe API is unavailable or slow.
  const existing = await getPaymentBySession(id);
  if (id.startsWith("cs_sim_")) {
    return existing?.status === "paid" ? existing : null;
  }

  const cachedUntil = verifiedSessionCache.get(id) || 0;
  if (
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

  const Stripe = (await import("stripe")).default;
  const stripe = new Stripe(secret);
  let session: StripeSessionLike;
  try {
    session = (await stripe.checkout.sessions.retrieve(id, {
      expand: ["line_items", "line_items.data.price.product", "payment_intent.latest_charge"],
    })) as unknown as StripeSessionLike;
  } catch {
    // Never discard an already-verified webhook payment on transient Stripe API failure
    return existing?.status === "paid" ? existing : null;
  }
  if (!isStripeSessionPaid(session)) {
    return existing?.status === "paid" ? existing : null;
  }

  const amount = session.amount_total ?? existing?.amountCents ?? 0;
  const resolved = resolveProductFromStripeSession(session, existing?.productKey);
  const weekly = isWeeklyProctorCheckout({
    productKey: resolved.productKey,
    amountCents: session.amount_subtotal ?? amount,
    mode: session.mode,
  });
  const finalProductKey = weekly
    ? "proctor-universal-proctor-bypass"
    : resolved.productKey;
  const finalProductLabel = weekly
    ? "Universal Proctor Weekly (HiddenMac)"
    : resolved.productLabel ?? existing?.productLabel ?? null;

  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id ?? existing?.subscriptionId ?? null;

  const piObj =
    session.payment_intent && typeof session.payment_intent === "object"
      ? session.payment_intent
      : null;
  const paymentIntent =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : piObj?.id ?? existing?.paymentIntent ?? null;
  const latestCharge = piObj?.latest_charge;
  const chargeId =
    typeof latestCharge === "string"
      ? latestCharge
      : latestCharge?.id ?? null;
  const receiptUrl =
    latestCharge && typeof latestCharge === "object"
      ? latestCharge.receipt_url ?? null
      : null;
  const customerId =
    typeof session.customer === "string"
      ? session.customer
      : session.customer?.id ?? null;
  const invoiceId =
    typeof session.invoice === "string"
      ? session.invoice
      : session.invoice?.id ?? null;

  const payment = await upsertPaidSession({
    sessionId: session.id,
    paymentIntent,
    chargeId,
    invoiceId,
    customerId,
    receiptUrl,
    amountCents: amount,
    currency: session.currency ?? "usd",
    productKey: finalProductKey,
    productLabel: finalProductLabel,
    customerEmail:
      session.customer_details?.email ||
      session.customer_email ||
      existing?.customerEmail ||
      null,
    subscriptionId,
    meta: {
      mode: session.mode,
      subscriptionId,
      chargeId,
      invoiceId,
      customerId,
      metadata: session.metadata,
    },
  });
  verifiedSessionCache.set(session.id, Date.now() + 2 * 60 * 1000);
  await attachSalePayment({
    saleId: resolved.saleId,
    sessionId: session.id,
    productKey: finalProductKey,
    productName: finalProductLabel || finalProductKey,
    paymentIntent: payment.paymentIntent,
    chargeId,
    stripeInvoiceId: invoiceId,
    subscriptionId,
    customerId,
    customerEmail: payment.customerEmail,
    customerName: session.customer_details?.name ?? null,
    geoCountry: session.customer_details?.address?.country ?? null,
    geoRegion: session.customer_details?.address?.state ?? null,
    geoCity: session.customer_details?.address?.city ?? null,
    currency: session.currency ?? "usd",
    paymentMethod: session.mode === "subscription" ? "stripe_recurring" : "stripe",
    amountCents: amount,
  });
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
    throw new Error(
      `Serial limit reached (${pay.maxSerials}) for this payment`,
    );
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
  ]) {
    try {
      await sql.query(col);
    } catch {
      /* exists */
    }
  }
}

/** Extend whitelist access when a subscription invoice is paid. Blocked keys stay blocked. */
export async function renewSubscriptionAccess(input: {
  subscriptionId: string;
  expiresAt: string;
}): Promise<void> {
  const sub = input.subscriptionId.trim();
  if (!sub) return;
  await ensureSubscriptionColumns();
  const sql = await getSql();
  await sql`
    UPDATE stripe_payments SET subscription_id = ${sub}, updated_at = now()
    WHERE subscription_id = ${sub}
       OR session_id IN (
         SELECT session_id FROM stripe_payments WHERE subscription_id = ${sub}
       )
  `;
  await sql`
    UPDATE machine_whitelist SET
      expires_at = ${input.expiresAt},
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
}): Promise<void> {
  const sub = input.subscriptionId.trim();
  if (!sub) return;
  await ensureSubscriptionColumns();
  const sql = await getSql();
  const ends = input.expiresAt?.trim() || new Date().toISOString();
  const stillOpen = new Date(ends).getTime() > Date.now();
  await sql`
    UPDATE machine_whitelist SET
      expires_at = ${ends},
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

const WEEKLY_PROCTOR_CENTS_MIN = 1600;
const WEEKLY_PROCTOR_CENTS_MAX = 1999;

/** The $17.99/week proctor Payment Link, with or without a client reference. */
export function isWeeklyProctorCheckout(input: {
  productKey?: string | null;
  amountCents?: number | null;
  mode?: string | null;
}): boolean {
  const key = (input.productKey || "").trim().toLowerCase();
  if (
    key === "proctor-universal-proctor-bypass" ||
    key === "proctor" ||
    key.startsWith("proctor-") ||
    key.includes("lockdown") ||
    key.includes("honorlock")
  ) {
    return true;
  }
  const cents = input.amountCents ?? -1;
  return (
    input.mode === "subscription" &&
    cents >= WEEKLY_PROCTOR_CENTS_MIN &&
    cents <= WEEKLY_PROCTOR_CENTS_MAX
  );
}

/**
 * Paid weekly proctor checkout → one active auth code on the serial list.
 * Later invoices extend it. A missed payment or a finished cancel expires it.
 */
export async function grantWeeklyProctorAccess(input: {
  sessionId: string;
  subscriptionId?: string | null;
  expiresAt?: string | null;
}): Promise<void> {
  const sessionId = input.sessionId.trim();
  if (!sessionId) return;
  const { issuePurchaseAuthKey } = await import("@/lib/server/whitelist");
  const expiresAt =
    input.expiresAt ||
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  await issuePurchaseAuthKey({
    productKey: "proctor",
    stripeSessionId: sessionId,
    keyName: "Proctor weekly · auth code",
    note: "Weekly proctor plan. Listed while the Stripe week is paid. Removed when that week ends or a renewal is not paid.",
    expiresAt,
    billingMode: "recurring",
    stripeSubscriptionId: input.subscriptionId ?? null,
  });
}

export async function paymentForSubscription(
  subscriptionId: string,
): Promise<{ sessionId: string; productKey: string; amountCents: number } | null> {
  const sub = subscriptionId.trim();
  if (!sub) return null;
  await ensureSubscriptionColumns();
  const sql = await getSql();
  const rows = (await sql`
    SELECT session_id, product_key, amount_cents FROM stripe_payments
    WHERE subscription_id = ${sub}
    ORDER BY created_at DESC
    LIMIT 1
  `) as Array<{ session_id: string; product_key: string | null; amount_cents: number | null }>;
  const row = rows[0];
  if (!row?.session_id) return null;
  return {
    sessionId: row.session_id,
    productKey: row.product_key || "",
    amountCents: Number(row.amount_cents ?? 0),
  };
}

export type AccountSubscription = {
  subscriptionId: string;
  sessionId: string;
  productKey: string;
  amountCents: number;
  currency: string;
  machineStatus: string | null;
  expiresAt: string | null;
  billingMode: string | null;
};

export async function listSubscriptionsForEmail(
  email: string,
): Promise<AccountSubscription[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];
  await ensureSubscriptionColumns();
  const { expireLapsedMachines } = await import("@/lib/server/whitelist");
  await expireLapsedMachines();
  const sql = await getSql();
  const rows = (await sql`
    SELECT
      p.subscription_id,
      p.session_id,
      p.product_key,
      p.amount_cents,
      p.currency,
      m.status AS machine_status,
      m.expires_at,
      m.billing_mode
    FROM stripe_payments p
    LEFT JOIN machine_whitelist m
      ON m.stripe_subscription_id = p.subscription_id
      OR m.stripe_session_id = p.session_id
    WHERE lower(COALESCE(p.customer_email, '')) = ${normalized}
      AND p.subscription_id IS NOT NULL
    ORDER BY p.created_at DESC
    LIMIT 20
  `) as Array<Record<string, unknown>>;
  const seen = new Set<string>();
  const out: AccountSubscription[] = [];
  for (const row of rows) {
    const subscriptionId = String(row.subscription_id || "");
    if (!subscriptionId || seen.has(subscriptionId)) continue;
    seen.add(subscriptionId);
    out.push({
      subscriptionId,
      sessionId: String(row.session_id || ""),
      productKey: String(row.product_key || ""),
      amountCents: Number(row.amount_cents || 0),
      currency: String(row.currency || "usd"),
      machineStatus: (row.machine_status as string) ?? null,
      expiresAt: row.expires_at
        ? new Date(row.expires_at as string).toISOString()
        : null,
      billingMode: (row.billing_mode as string) ?? null,
    });
  }
  return out;
}

/** Stop renewal. The serial stays until the week already paid for ends. */
export async function cancelSubscriptionAtPeriodEnd(input: {
  email: string;
  subscriptionId: string;
}): Promise<{ expiresAt: string | null; status: string }> {
  const owned = await listSubscriptionsForEmail(input.email);
  const match = owned.find((row) => row.subscriptionId === input.subscriptionId);
  if (!match) throw new Error("Subscription not found on this account");
  const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!apiKey) throw new Error("Stripe is not configured on the server");
  const Stripe = (await import("stripe")).default;
  const stripe = new Stripe(apiKey);
  const updated = await stripe.subscriptions.update(input.subscriptionId, {
    cancel_at_period_end: true,
  });
  const periodEnd = (updated as { current_period_end?: number | null }).current_period_end;
  const expiresAt = periodEnd ? new Date(periodEnd * 1000).toISOString() : match.expiresAt;
  if (expiresAt) {
    await endSubscriptionAccess({
      subscriptionId: input.subscriptionId,
      expiresAt,
    });
  }
  return { expiresAt, status: updated.status };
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
