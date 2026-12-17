/**
 * Checkout acceptance, Bluenest invoice/receipt, and delivery proof record.
 * Receipts can ONLY be generated after a verified paid purchase.
 * Customer receipts show verified purchase + itemized add-ons + delivery proof;
 * Admin evidence packages include full network, browser, ToS hash, and Stripe audit trails.
 */
import { createHash, randomBytes, randomInt } from "node:crypto";
import { getSql } from "@/lib/db";
import { getTermsForProduct, isServiceProductKey } from "@/lib/terms";

export type SaleAddonItem = {
  id: string;
  label: string;
  priceUsd: number;
};

export type SaleRecord = {
  id: string;
  invoiceNumber: string;
  termsVersion: string;
  termsText: string;
  acceptedAt: string;
  ip: string | null;
  userAgent: string | null;
  productKey: string;
  productName: string;
  amountCents: number;
  currency: string;
  customerEmail: string | null;
  customerName: string | null;
  contactInfo: string | null;
  userId: string | null;
  geoCountry: string | null;
  geoRegion: string | null;
  geoCity: string | null;
  acceptLanguage: string | null;
  clientTimezone: string | null;
  clientPlatform: string | null;
  clientScreen: string | null;
  tosViewedAt: string | null;
  tosSha256: string | null;
  digitalSignature: string | null;
  serviceDetails: string | null;
  addons: SaleAddonItem[];
  paymentMethod: string;
  deliveredUrl: string | null;
  issuedKeyId: string | null;
  trackingToken: string | null;
  proofSha256: string | null;
  status: string;
  simulated: boolean;
  sessionId: string | null;
  paymentIntent: string | null;
  chargeId: string | null;
  stripeInvoiceId: string | null;
  subscriptionId: string | null;
  customerId: string | null;
  paidAt: string | null;
  deliveredAt: string | null;
  deliverySummary: string | null;
  emailVerifiedAt: string | null;
};

let ready: Promise<void> | null = null;

function uid(prefix: string) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function iso(value: unknown): string | null {
  if (!value) return null;
  const d = new Date(value as string);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function parseAddons(raw: unknown): SaleAddonItem[] {
  if (!raw || typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x === "object")
      .map((x) => ({
        id: String((x as Record<string, unknown>).id || ""),
        label: String((x as Record<string, unknown>).label || "").slice(0, 120),
        priceUsd: Math.max(0, Number((x as Record<string, unknown>).priceUsd) || 0),
      }))
      .filter((x) => x.label);
  } catch {
    return [];
  }
}

export function isSalePaid(sale: Pick<SaleRecord, "paidAt" | "status" | "simulated"> | null | undefined): boolean {
  if (!sale) return false;
  if (sale.paidAt) return true;
  const st = (sale.status || "").toLowerCase();
  if (st === "paid" || st === "delivered" || st === "completed") return true;
  if (sale.simulated && st !== "accepted") return true;
  return false;
}

export function computeDeliveryProofHash(input: {
  invoiceNumber: string;
  sessionId?: string | null;
  productKey: string;
  amountCents: number;
  acceptedAt: string;
  paidAt?: string | null;
  deliveredAt?: string | null;
  tosSha256?: string | null;
  deliverySummary?: string | null;
  deliveredUrl?: string | null;
  issuedKeyId?: string | null;
  trackingToken?: string | null;
}): string {
  return sha256Hex(
    [
      input.invoiceNumber,
      input.sessionId || "",
      input.productKey,
      String(input.amountCents),
      input.acceptedAt,
      input.paidAt || "",
      input.deliveredAt || "",
      input.tosSha256 || "",
      input.deliverySummary || "",
      input.deliveredUrl || "",
      input.issuedKeyId || "",
      input.trackingToken || "",
    ].join("|"),
  );
}

export function splitClientRef(ref: string | null | undefined): {
  productKey: string;
  saleId: string | null;
} {
  const raw = (ref || "").trim();
  if (!raw) return { productKey: "", saleId: null };
  // Preferred Stripe-safe delimiter (`productKey__sale_...`)
  const dbl = raw.lastIndexOf("__sale_");
  if (dbl > 0) {
    return { productKey: raw.slice(0, dbl), saleId: raw.slice(dbl + 2) };
  }
  // Legacy delimiter (`productKey~sale_...`)
  const i = raw.lastIndexOf("~");
  if (i > 0 && raw.slice(i + 1).startsWith("sale_")) {
    return { productKey: raw.slice(0, i), saleId: raw.slice(i + 1) };
  }
  return { productKey: raw, saleId: null };
}

export async function ensureSaleTables(): Promise<void> {
  if (ready) return ready;
  ready = (async () => {
    const sql = await getSql();
    await sql.query(`
CREATE TABLE IF NOT EXISTS sale_records (
  id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  terms_version TEXT NOT NULL,
  terms_text TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL,
  ip TEXT,
  user_agent TEXT,
  product_key TEXT NOT NULL,
  product_name TEXT NOT NULL,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'usd',
  customer_email TEXT,
  customer_name TEXT,
  contact_info TEXT,
  geo_country TEXT,
  geo_region TEXT,
  geo_city TEXT,
  accept_language TEXT,
  client_timezone TEXT,
  client_platform TEXT,
  client_screen TEXT,
  tos_viewed_at TIMESTAMPTZ,
  tos_sha256 TEXT,
  digital_signature TEXT,
  service_details TEXT,
  addons_json TEXT,
  payment_method TEXT DEFAULT 'stripe',
  delivered_url TEXT,
  issued_key_id TEXT,
  tracking_token TEXT,
  proof_sha256 TEXT,
  status TEXT NOT NULL DEFAULT 'accepted',
  simulated BOOLEAN NOT NULL DEFAULT false,
  session_id TEXT,
  payment_intent TEXT,
  charge_id TEXT,
  stripe_invoice_id TEXT,
  subscription_id TEXT,
  customer_id TEXT,
  paid_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  delivery_summary TEXT,
  email_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`);
    for (const col of [
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS customer_name TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS contact_info TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS geo_country TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS geo_region TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS geo_city TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS accept_language TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS client_timezone TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS client_platform TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS client_screen TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS tos_viewed_at TIMESTAMPTZ`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS tos_sha256 TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS digital_signature TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS service_details TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS addons_json TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'stripe'`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS delivered_url TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS issued_key_id TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS tracking_token TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS proof_sha256 TEXT`,
      `ALTER TABLE sale_records ADD COLUMN IF NOT EXISTS user_id TEXT`,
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
    await sql.query(
      `CREATE INDEX IF NOT EXISTS sale_records_session_idx ON sale_records (session_id)`,
    );
    await sql.query(
      `CREATE INDEX IF NOT EXISTS sale_records_tracking_idx ON sale_records (tracking_token)`,
    );
    await sql.query(
      `CREATE INDEX IF NOT EXISTS sale_records_user_idx ON sale_records (user_id) WHERE user_id IS NOT NULL`,
    );
    await sql.query(`
CREATE TABLE IF NOT EXISTS sale_email_otps (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`);
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

function rowToSale(r: Record<string, unknown>): SaleRecord {
  const termsText = String(r.terms_text ?? "");
  return {
    id: String(r.id),
    invoiceNumber: String(r.invoice_number),
    termsVersion: String(r.terms_version),
    termsText,
    acceptedAt: iso(r.accepted_at) || new Date().toISOString(),
    ip: (r.ip as string) ?? null,
    userAgent: (r.user_agent as string) ?? null,
    productKey: String(r.product_key),
    productName: String(r.product_name),
    amountCents: Number(r.amount_cents ?? 0),
    currency: String(r.currency ?? "usd"),
    customerEmail: (r.customer_email as string) ?? null,
    customerName: (r.customer_name as string) ?? null,
    contactInfo: (r.contact_info as string) ?? null,
    userId: (r.user_id as string) ?? null,
    geoCountry: (r.geo_country as string) ?? null,
    geoRegion: (r.geo_region as string) ?? null,
    geoCity: (r.geo_city as string) ?? null,
    acceptLanguage: (r.accept_language as string) ?? null,
    clientTimezone: (r.client_timezone as string) ?? null,
    clientPlatform: (r.client_platform as string) ?? null,
    clientScreen: (r.client_screen as string) ?? null,
    tosViewedAt: iso(r.tos_viewed_at),
    tosSha256: (r.tos_sha256 as string) ?? (termsText ? sha256Hex(termsText) : null),
    digitalSignature: (r.digital_signature as string) ?? null,
    serviceDetails: (r.service_details as string) ?? null,
    addons: parseAddons(r.addons_json),
    paymentMethod: String(r.payment_method ?? "stripe"),
    deliveredUrl: (r.delivered_url as string) ?? null,
    issuedKeyId: (r.issued_key_id as string) ?? null,
    trackingToken: (r.tracking_token as string) ?? null,
    proofSha256: (r.proof_sha256 as string) ?? null,
    status: String(r.status ?? "accepted"),
    simulated: r.simulated === true || r.simulated === "true",
    sessionId: (r.session_id as string) ?? null,
    paymentIntent: (r.payment_intent as string) ?? null,
    chargeId: (r.charge_id as string) ?? null,
    stripeInvoiceId: (r.stripe_invoice_id as string) ?? null,
    subscriptionId: (r.subscription_id as string) ?? null,
    customerId: (r.customer_id as string) ?? null,
    paidAt: iso(r.paid_at),
    deliveredAt: iso(r.delivered_at),
    deliverySummary: (r.delivery_summary as string) ?? null,
    emailVerifiedAt: iso(r.email_verified_at),
  };
}

function invoiceNumber(): string {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `BN-${y}${m}${day}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export async function recordAcceptance(input: {
  productKey: string;
  productName: string;
  amountCents: number;
  currency?: string;
  ip?: string | null;
  userAgent?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  contactInfo?: string | null;
  userId?: string | null;
  geoCountry?: string | null;
  geoRegion?: string | null;
  geoCity?: string | null;
  acceptLanguage?: string | null;
  clientTimezone?: string | null;
  clientPlatform?: string | null;
  clientScreen?: string | null;
  tosViewedAt?: string | null;
  digitalSignature?: string | null;
  serviceDetails?: string | null;
  addons?: SaleAddonItem[] | null;
  paymentMethod?: string | null;
  simulated?: boolean;
}): Promise<SaleRecord> {
  if (!input.productKey.trim() || !input.productName.trim()) {
    throw new Error("Product is required");
  }
  await ensureSaleTables();
  const sql = await getSql();
  const id = uid("sale");
  const number = invoiceNumber();
  const acceptedAt = new Date().toISOString();
  const termsSpec = getTermsForProduct(input.productKey);
  const termsText = termsSpec.plainText;
  const tosSha256 = sha256Hex(termsText);
  const tosViewedAt = iso(input.tosViewedAt);
  const cleanAddons = Array.isArray(input.addons)
    ? input.addons
        .filter((a) => a && typeof a.label === "string" && a.label.trim())
        .slice(0, 25)
        .map((a) => ({
          id: String(a.id || "").slice(0, 64),
          label: a.label.trim().slice(0, 120),
          priceUsd: Math.max(0, Math.round(Number(a.priceUsd) || 0)),
        }))
    : [];
  const addonsJson = cleanAddons.length ? JSON.stringify(cleanAddons) : null;

  await sql`
    INSERT INTO sale_records (
      id, invoice_number, terms_version, terms_text, accepted_at, ip, user_agent,
      product_key, product_name, amount_cents, currency,
      customer_email, customer_name, contact_info, user_id,
      geo_country, geo_region, geo_city,
      accept_language, client_timezone, client_platform, client_screen,
      tos_viewed_at, tos_sha256, digital_signature, service_details, addons_json, payment_method,
      status, simulated
    ) VALUES (
      ${id}, ${number}, ${termsSpec.version}, ${termsText}, ${acceptedAt},
      ${input.ip ?? null}, ${(input.userAgent || "").slice(0, 400) || null},
      ${input.productKey.trim()}, ${input.productName.trim().slice(0, 160)},
      ${Math.max(0, Math.round(input.amountCents))}, ${input.currency || "usd"},
      ${(input.customerEmail || "").trim().slice(0, 160) || null},
      ${(input.customerName || "").trim().slice(0, 140) || null},
      ${(input.contactInfo || "").trim().slice(0, 180) || null},
      ${(input.userId || "").trim().slice(0, 120) || null},
      ${(input.geoCountry || "").trim().slice(0, 64) || null},
      ${(input.geoRegion || "").trim().slice(0, 80) || null},
      ${(input.geoCity || "").trim().slice(0, 80) || null},
      ${(input.acceptLanguage || "").trim().slice(0, 160) || null},
      ${(input.clientTimezone || "").trim().slice(0, 80) || null},
      ${(input.clientPlatform || "").trim().slice(0, 80) || null},
      ${(input.clientScreen || "").trim().slice(0, 40) || null},
      ${tosViewedAt}, ${tosSha256},
      ${(input.digitalSignature || "").trim().slice(0, 140) || null},
      ${(input.serviceDetails || "").trim().slice(0, 1200) || null},
      ${addonsJson},
      ${(input.paymentMethod || "stripe").trim().slice(0, 32)},
      'accepted', ${input.simulated === true}
    )
  `;
  const rows = (await sql`SELECT * FROM sale_records WHERE id = ${id}`) as Array<
    Record<string, unknown>
  >;
  return rowToSale(rows[0]!);
}

export async function getSale(id: string): Promise<SaleRecord | null> {
  await ensureSaleTables();
  const sql = await getSql();
  const rows = (await sql`
    SELECT * FROM sale_records WHERE id = ${id.trim()} LIMIT 1
  `) as Array<Record<string, unknown>>;
  return rows[0] ? rowToSale(rows[0]) : null;
}

export async function getSaleBySession(sessionId: string): Promise<SaleRecord | null> {
  await ensureSaleTables();
  const sql = await getSql();
  const rows = (await sql`
    SELECT * FROM sale_records WHERE session_id = ${sessionId.trim()} LIMIT 1
  `) as Array<Record<string, unknown>>;
  return rows[0] ? rowToSale(rows[0]) : null;
}

/**
 * Attach verified payment to an existing acceptance record, OR if a verified paid
 * Stripe checkout arrived without a pre-created saleId (e.g. direct Payment Link),
 * create a paid sale_records row so the paying customer can still generate a receipt.
 */
export async function attachSalePayment(input: {
  saleId?: string | null;
  sessionId: string;
  productKey?: string | null;
  productName?: string | null;
  paymentIntent?: string | null;
  chargeId?: string | null;
  stripeInvoiceId?: string | null;
  subscriptionId?: string | null;
  customerId?: string | null;
  customerEmail?: string | null;
  customerName?: string | null;
  userId?: string | null;
  geoCountry?: string | null;
  geoRegion?: string | null;
  geoCity?: string | null;
  paymentMethod?: string | null;
  amountCents?: number;
  currency?: string | null;
}): Promise<SaleRecord | null> {
  if (!input.saleId && !input.sessionId) return null;
  await ensureSaleTables();
  const sql = await getSql();
  const paidAt = new Date().toISOString();

  if (input.saleId) {
    const existing = await getSale(input.saleId);
    if (existing) {
      const amountCents =
        (input.amountCents ?? 0) > 0 ? Math.round(input.amountCents!) : existing.amountCents;
      const proof = computeDeliveryProofHash({
        invoiceNumber: existing.invoiceNumber,
        sessionId: input.sessionId,
        productKey: existing.productKey,
        amountCents,
        acceptedAt: existing.acceptedAt,
        paidAt: existing.paidAt || paidAt,
        deliveredAt: existing.deliveredAt,
        tosSha256: existing.tosSha256,
        deliverySummary: existing.deliverySummary,
        deliveredUrl: existing.deliveredUrl,
        issuedKeyId: existing.issuedKeyId,
        trackingToken: existing.trackingToken,
      });
      await sql`
        UPDATE sale_records SET
          session_id = ${input.sessionId},
          payment_intent = COALESCE(${input.paymentIntent ?? null}, payment_intent),
          charge_id = COALESCE(${input.chargeId ?? null}, charge_id),
          stripe_invoice_id = COALESCE(${input.stripeInvoiceId ?? null}, stripe_invoice_id),
          subscription_id = COALESCE(${input.subscriptionId ?? null}, subscription_id),
          customer_id = COALESCE(${input.customerId ?? null}, customer_id),
          customer_email = COALESCE(${input.customerEmail ?? null}, customer_email),
          customer_name = COALESCE(${input.customerName ?? null}, customer_name),
          user_id = COALESCE(user_id, ${input.userId ?? null}),
          geo_country = COALESCE(${input.geoCountry ?? null}, geo_country),
          geo_region = COALESCE(${input.geoRegion ?? null}, geo_region),
          geo_city = COALESCE(${input.geoCity ?? null}, geo_city),
          payment_method = COALESCE(${input.paymentMethod ?? null}, payment_method),
          amount_cents = ${amountCents},
          status = CASE WHEN status = 'delivered' THEN status ELSE 'paid' END,
          paid_at = COALESCE(paid_at, ${paidAt}),
          proof_sha256 = ${proof}
        WHERE id = ${input.saleId}
      `;
      return getSale(input.saleId);
    }
  }

  const bySession = await getSaleBySession(input.sessionId);
  if (bySession) {
    const amountCents =
      (input.amountCents ?? 0) > 0 ? Math.round(input.amountCents!) : bySession.amountCents;
    const proof = computeDeliveryProofHash({
      invoiceNumber: bySession.invoiceNumber,
      sessionId: input.sessionId,
      productKey: bySession.productKey,
      amountCents,
      acceptedAt: bySession.acceptedAt,
      paidAt: bySession.paidAt || paidAt,
      deliveredAt: bySession.deliveredAt,
      tosSha256: bySession.tosSha256,
      deliverySummary: bySession.deliverySummary,
      deliveredUrl: bySession.deliveredUrl,
      issuedKeyId: bySession.issuedKeyId,
      trackingToken: bySession.trackingToken,
    });
    await sql`
      UPDATE sale_records SET
        payment_intent = COALESCE(${input.paymentIntent ?? null}, payment_intent),
        charge_id = COALESCE(${input.chargeId ?? null}, charge_id),
        stripe_invoice_id = COALESCE(${input.stripeInvoiceId ?? null}, stripe_invoice_id),
        subscription_id = COALESCE(${input.subscriptionId ?? null}, subscription_id),
        customer_id = COALESCE(${input.customerId ?? null}, customer_id),
        customer_email = COALESCE(${input.customerEmail ?? null}, customer_email),
        customer_name = COALESCE(${input.customerName ?? null}, customer_name),
        user_id = COALESCE(user_id, ${input.userId ?? null}),
        geo_country = COALESCE(${input.geoCountry ?? null}, geo_country),
        geo_region = COALESCE(${input.geoRegion ?? null}, geo_region),
        geo_city = COALESCE(${input.geoCity ?? null}, geo_city),
        amount_cents = ${amountCents},
        paid_at = COALESCE(paid_at, ${paidAt}),
        status = CASE WHEN status = 'delivered' THEN status ELSE 'paid' END,
        proof_sha256 = ${proof}
      WHERE session_id = ${input.sessionId}
    `;
    return getSaleBySession(input.sessionId);
  }

  // Verified paid Stripe session with no pre-created acceptance row — create paid receipt record
  if (input.productKey || (input.amountCents ?? 0) > 0) {
    const id = uid("sale");
    const number = invoiceNumber();
    const pk = (input.productKey || "examhub").trim();
    const termsSpec = getTermsForProduct(pk);
    const termsText = termsSpec.plainText;
    const tosSha256 = sha256Hex(termsText);
    const pname = (input.productName || pk).trim().slice(0, 160);
    const amountCents = Math.max(0, Math.round(input.amountCents ?? 0));
    const proof = computeDeliveryProofHash({
      invoiceNumber: number,
      sessionId: input.sessionId,
      productKey: pk,
      amountCents,
      acceptedAt: paidAt,
      paidAt,
      tosSha256,
    });
    await sql`
      INSERT INTO sale_records (
        id, invoice_number, terms_version, terms_text, accepted_at,
        product_key, product_name, amount_cents, currency,
        customer_email, customer_name, user_id, geo_country, geo_region, geo_city,
        tos_sha256, payment_method, status, simulated,
        session_id, payment_intent, charge_id, stripe_invoice_id,
        subscription_id, customer_id, paid_at, proof_sha256
      ) VALUES (
        ${id}, ${number}, ${termsSpec.version}, ${termsText}, ${paidAt},
        ${pk}, ${pname}, ${amountCents}, ${input.currency || "usd"},
        ${input.customerEmail ?? null}, ${input.customerName ?? null}, ${input.userId ?? null},
        ${input.geoCountry ?? null}, ${input.geoRegion ?? null}, ${input.geoCity ?? null},
        ${tosSha256}, ${input.paymentMethod || "stripe"}, 'paid', false,
        ${input.sessionId}, ${input.paymentIntent ?? null}, ${input.chargeId ?? null},
        ${input.stripeInvoiceId ?? null}, ${input.subscriptionId ?? null},
        ${input.customerId ?? null}, ${paidAt}, ${proof}
      )
    `;
    return getSale(id);
  }

  return null;
}

export async function markSaleDelivered(input: {
  sessionId?: string | null;
  saleId?: string | null;
  summary: string;
  deliveredUrl?: string | null;
  issuedKeyId?: string | null;
  trackingToken?: string | null;
}): Promise<void> {
  await ensureSaleTables();
  const sql = await getSql();
  const at = new Date().toISOString();
  const summary = input.summary.trim().slice(0, 2000);
  if (!summary) return;

  const target =
    (input.saleId ? await getSale(input.saleId) : null) ||
    (input.sessionId ? await getSaleBySession(input.sessionId) : null);

  if (!target) return;

  const deliveredAt = target.deliveredAt || at;
  const deliveredUrl = input.deliveredUrl?.trim() || target.deliveredUrl || null;
  const issuedKeyId = input.issuedKeyId?.trim() || target.issuedKeyId || null;
  const trackingToken = input.trackingToken?.trim() || target.trackingToken || null;
  const finalSummary = target.deliverySummary || summary;
  const proof = computeDeliveryProofHash({
    invoiceNumber: target.invoiceNumber,
    sessionId: target.sessionId,
    productKey: target.productKey,
    amountCents: target.amountCents,
    acceptedAt: target.acceptedAt,
    paidAt: target.paidAt,
    deliveredAt,
    tosSha256: target.tosSha256,
    deliverySummary: finalSummary,
    deliveredUrl,
    issuedKeyId,
    trackingToken,
  });

  await sql`
    UPDATE sale_records SET
      delivered_at = COALESCE(delivered_at, ${deliveredAt}),
      delivery_summary = COALESCE(delivery_summary, ${summary}),
      delivered_url = COALESCE(${deliveredUrl}, delivered_url),
      issued_key_id = COALESCE(${issuedKeyId}, issued_key_id),
      tracking_token = COALESCE(${trackingToken}, tracking_token),
      proof_sha256 = ${proof},
      status = 'delivered'
    WHERE id = ${target.id}
  `;
}

export async function listSales(query: string, limit = 200): Promise<SaleRecord[]> {
  await ensureSaleTables();
  const sql = await getSql();
  const cap = Math.max(1, Math.min(500, limit));
  const rows = (await sql`
    SELECT * FROM sale_records ORDER BY accepted_at DESC LIMIT ${cap}
  `) as Array<Record<string, unknown>>;
  const q = query.trim().toLowerCase();
  const sales = rows.map(rowToSale);
  if (!q) return sales;
  return sales.filter((s) =>
    [
      s.id,
      s.invoiceNumber,
      s.customerName,
      s.customerEmail,
      s.contactInfo,
      s.productKey,
      s.productName,
      s.sessionId,
      s.paymentIntent,
      s.chargeId,
      s.stripeInvoiceId,
      s.subscriptionId,
      s.customerId,
      s.ip,
      s.geoCountry,
      s.geoCity,
      s.trackingToken,
      s.status,
    ]
      .join(" ")
      .toLowerCase()
      .includes(q),
  );
}

function money(cents: number, currency: string) {
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: (currency || "usd").toUpperCase(),
  });
}

function when(isoValue: string | null) {
  if (!isoValue) return "—";
  const d = new Date(isoValue);
  return `${d.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC")}`;
}

export function renderInvoiceHtml(sale: SaleRecord, mode: "customer" | "evidence"): string {
  const evidence = mode === "evidence";
  const isService = isServiceProductKey(sale.productKey);
  const serviceCategoryLabel = sale.productKey.toLowerCase().includes("internship")
    ? "CONCIERGE INTERNSHIP PLACEMENT SERVICE"
    : sale.productKey.toLowerCase().includes("research")
      ? "ACADEMIC RESEARCH & PUBLICATION SERVICE"
      : "DIGITAL SOFTWARE LICENSE";
  const addonsTotalCents = sale.addons.reduce(
    (sum, item) => sum + Math.round((item.priceUsd || 0) * 100),
    0,
  );
  const baseCents = Math.max(0, sale.amountCents - addonsTotalCents);
  const geoDisplay = [sale.geoCity, sale.geoRegion, sale.geoCountry]
    .filter(Boolean)
    .join(", ");

  const lineItemsHtml = `
    <table class="items">
      <thead>
        <tr>
          <th>${isService ? "Service Package &amp; Itemized Options" : "Item / SKU"}</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>${escapeHtml(sale.productName)}</strong> <span class="muted">(${escapeHtml(sale.productKey)})</span></td>
          <td class="num">${escapeHtml(money(baseCents, sale.currency))}</td>
        </tr>
        ${sale.addons
          .map(
            (a) =>
              `<tr><td>+ ${escapeHtml(a.label)}</td><td class="num">${a.priceUsd === 0 ? "Included ($0.00)" : escapeHtml(money(Math.round(a.priceUsd * 100), sale.currency))}</td></tr>`,
          )
          .join("")}
        <tr class="total-row">
          <td>Total Paid (${escapeHtml((sale.currency || "usd").toUpperCase())})</td>
          <td class="num">${escapeHtml(money(sale.amountCents, sale.currency))}</td>
        </tr>
      </tbody>
    </table>
  `;

  const serviceScopeHtml = isService && sale.serviceDetails
    ? `<h2>Authorized Service Scope &amp; Configuration</h2><div class="proof-box"><p>${escapeHtml(sale.serviceDetails)}</p></div>`
    : "";

  const rows: Array<[string, string]> = [
    ["Receipt / Invoice #", sale.invoiceNumber],
    ["Fulfillment Type", serviceCategoryLabel],
    ["Payment Status", isSalePaid(sale) ? `PAID · ${sale.status.toUpperCase()}` : sale.status.toUpperCase()],
    ["Payment Method", sale.paymentMethod.toUpperCase()],
    ["Customer Name", sale.customerName || "—"],
    ["Digital Signature", sale.digitalSignature ? `/s/ ${sale.digitalSignature} (signed ${when(sale.acceptedAt)})` : "—"],
    ["Customer Email", sale.customerEmail || "—"],
    ["Contact", sale.contactInfo || "—"],
    ["Paid At (UTC)", when(sale.paidAt)],
    ["Delivered / Initiated (UTC)", when(sale.deliveredAt)],
    ["Agreement Accepted (UTC)", when(sale.acceptedAt)],
    ["Terms Opened / Viewed", sale.tosViewedAt ? when(sale.tosViewedAt) : "Confirmed prior to signature"],
    ["Agreement Version", sale.termsVersion],
    ["Agreement SHA-256", sale.tosSha256 || "—"],
  ];

  if (sale.issuedKeyId) {
    rows.push(["Issued License / Key ID", sale.issuedKeyId]);
  }
  if (sale.trackingToken) {
    rows.push(["Order Tracking Portal", `/progress/${sale.trackingToken}`]);
  }
  if (sale.deliveredUrl) {
    rows.push(["Delivered Digital Asset", sale.deliveredUrl]);
  }
  if (sale.proofSha256) {
    rows.push(["Fulfillment Proof SHA-256", sale.proofSha256]);
  }

  if (evidence) {
    rows.push(
      ["Checkout Session ID", sale.sessionId || "—"],
      ["Stripe Payment Intent", sale.paymentIntent || "—"],
      ["Stripe Charge ID", sale.chargeId || "—"],
      ["Stripe Invoice ID", sale.stripeInvoiceId || "—"],
      ["Stripe Subscription ID", sale.subscriptionId || "—"],
      ["Stripe Customer ID", sale.customerId || "—"],
      ["Buyer IP Address", sale.ip || "—"],
      ["Buyer Geo (Edge/Billing)", geoDisplay || "—"],
      ["User-Agent", sale.userAgent || "—"],
      ["Accept-Language", sale.acceptLanguage || "—"],
      ["Client Timezone", sale.clientTimezone || "—"],
      ["Client Platform / Screen", [sale.clientPlatform, sale.clientScreen].filter(Boolean).join(" · ") || "—"],
      ["Email Verified At", when(sale.emailVerifiedAt)],
      ["Internal Record ID", sale.id],
      ["Simulated Test Mode", sale.simulated ? "YES — not a live charge" : "NO — live verified payment"],
    );
  } else {
    if (sale.sessionId) {
      rows.push(["Reference Session", sale.sessionId]);
    }
    if (sale.subscriptionId) {
      rows.push(["Recurring Subscription", sale.subscriptionId]);
    }
  }

  const body = rows
    .map(
      ([k, v]) =>
        `<tr><th>${escapeHtml(k)}</th><td class="mono-wrap">${escapeHtml(v)}</td></tr>`,
    )
    .join("");

  const delivery = `
    <h2>${isService ? "Service Fulfillment &amp; Milestone Proof" : "Electronic Delivery &amp; Fulfillment Proof"}</h2>
    <div class="proof-box">
      <p>${escapeHtml(sale.deliverySummary || (isService ? "Concierge service initiated upon verified payment. Live tracking milestones and electronic deliverables are issued via the tracking portal below." : sale.deliveredAt ? "Digital product access delivered electronically." : "Fulfillment recorded upon verified payment."))}</p>
      ${sale.deliveredUrl ? `<p class="small"><strong>${isService ? "Service Portal / Deliverable:" : "Delivered Resource:"}</strong> ${escapeHtml(sale.deliveredUrl)}</p>` : ""}
      ${sale.trackingToken ? `<p class="small"><strong>Live Order Tracking Link:</strong> https://examhub.shop/progress/${escapeHtml(sale.trackingToken)}</p>` : ""}
      ${sale.digitalSignature ? `<p class="small"><strong>Signed By:</strong> <em>/s/ ${escapeHtml(sale.digitalSignature)}</em> at ${escapeHtml(when(sale.acceptedAt))}</p>` : ""}
      ${sale.proofSha256 ? `<p class="small"><strong>Cryptographic Verification Seal (SHA-256):</strong> <code>${escapeHtml(sale.proofSha256)}</code></p>` : ""}
    </div>
  `;

  const terms = evidence
    ? `<h2>Accepted ${isService ? "Service Agreement" : "Terms of Sale"} (Full Verbatim Snapshot)</h2><pre>${escapeHtml(sale.termsText)}</pre>`
    : isService
      ? `<p class="note">This official service receipt confirms verified payment, digital signature execution, and acceptance of the ExamHub Concierge Service Agreement (version ${escapeHtml(sale.termsVersion)}, SHA-256 ${escapeHtml((sale.tosSha256 || "").slice(0, 16))}…). Milestone updates and deliverables are tracked electronically via your private tracking link.</p>`
      : `<p class="note">This receipt confirms verified payment and acceptance of the Bluenest / ExamHub Terms of Sale (version ${escapeHtml(sale.termsVersion)}, SHA-256 ${escapeHtml((sale.tosSha256 || "").slice(0, 16))}…) prior to purchase.</p>`;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(sale.invoiceNumber)} · Bluenest / ExamHub Receipt</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; background: #f1f5f9; }
  main { max-width: 820px; margin: 24px auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 16px; padding: 32px 36px; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06); }
  .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 20px; }
  .brand { letter-spacing: 0.16em; font-size: 12px; font-weight: 800; color: #1d4ed8; margin: 0; }
  h1 { font-size: 26px; margin: 4px 0 4px; color: #0f172a; }
  .sub { color: #475569; margin: 0; font-size: 13px; }
  .pill { display: inline-block; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; background: #dcfce7; color: #166534; border: 1px solid #86efac; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { text-align: left; vertical-align: top; padding: 8px 6px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
  th { width: 230px; color: #475569; font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
  .items { margin: 14px 0 22px; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; }
  .items thead th { background: #f8fafc; width: auto; padding: 10px 12px; }
  .items td { padding: 10px 12px; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .total-row td { font-weight: 800; background: #f8fafc; border-top: 2px solid #cbd5e1; border-bottom: 0; font-size: 15px; }
  .muted { color: #64748b; font-weight: 400; font-size: 12px; }
  .mono-wrap { word-break: break-word; }
  h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.06em; color: #1e293b; margin: 24px 0 8px; }
  .proof-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px 16px; font-size: 13px; line-height: 1.5; }
  .proof-box p { margin: 0 0 8px; }
  .proof-box p:last-child { margin-bottom: 0; }
  .small { font-size: 12px; color: #334155; word-break: break-all; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; background: #e2e8f0; padding: 2px 5px; border-radius: 4px; }
  pre { white-space: pre-wrap; font-family: Georgia, serif; font-size: 12px; line-height: 1.5; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; }
  .note { font-size: 12px; color: #475569; line-height: 1.6; margin-top: 18px; }
  .actions { margin-top: 20px; display: flex; gap: 10px; }
  .btn { background: #0f172a; color: #fff; border: 0; padding: 9px 16px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; }
  @media print { body { background: #fff; } main { border: 0; box-shadow: none; margin: 0; padding: 0; } .actions { display: none; } }
  @media (max-width: 600px) { main { margin: 8px; padding: 20px; } th { width: 130px; } }
</style>
</head>
<body>
<main>
  <div class="head">
    <div>
      <p class="brand">EXAMHUB · BLUENEST</p>
      <h1>${evidence ? "Verified Payment &amp; Delivery Evidence" : isService ? "Official Service Agreement &amp; Receipt" : "Official Purchase Receipt"}</h1>
      <p class="sub">${escapeHtml(sale.invoiceNumber)} · ${escapeHtml(serviceCategoryLabel)}${sale.simulated ? " · SIMULATED TEST RECORD" : ""}</p>
    </div>
    <span class="pill">${isSalePaid(sale) ? "VERIFIED PAID" : escapeHtml(sale.status.toUpperCase())}</span>
  </div>
  ${lineItemsHtml}
  ${serviceScopeHtml}
  <h2>Transaction &amp; Verification Details</h2>
  <table>${body}</table>
  ${delivery}
  ${terms}
  <div class="actions">
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
</main>
</body>
</html>`;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&" + "amp;")
    .replace(/</g, "&" + "lt;")
    .replace(/>/g, "&" + "gt;")
    .replace(/"/g, "&" + "quot;");
}

function hashCode(code: string) {
  const secret = process.env.BETTER_AUTH_SECRET || "examhub-otp";
  return createHash("sha256").update(`${secret}:${code}`).digest("hex");
}

async function sendEmail(to: string, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    throw new Error("Set RESEND_API_KEY and INVOICE_FROM to email invoices");
  }
  const from = process.env.INVOICE_FROM?.trim() || "Bluenest <invoices@examhub.shop>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ from, to, subject, html }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text.slice(0, 180) || "Email provider rejected the message");
  }
}

export async function sendInvoiceOtp(saleId: string, email: string): Promise<void> {
  const sale = await getSale(saleId);
  if (!sale) throw new Error("Invoice not found");
  if (!isSalePaid(sale)) {
    throw new Error("Receipt is only available after a completed purchase");
  }
  const to = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error("Enter a valid email");
  await ensureSaleTables();
  const sql = await getSql();
  const recent = (await sql`
    SELECT id FROM sale_email_otps
    WHERE sale_id = ${sale.id} AND created_at > now() - interval '60 seconds'
    LIMIT 1
  `) as Array<{ id: string }>;
  if (recent[0]) throw new Error("Wait a minute before requesting another code");
  const code = String(randomInt(100000, 1000000));
  await sql`
    INSERT INTO sale_email_otps (id, sale_id, email, code_hash, expires_at)
    VALUES (${uid("otp")}, ${sale.id}, ${to}, ${hashCode(code)}, now() + interval '10 minutes')
  `;
  await sendEmail(
    to,
    `Your receipt code for ${sale.invoiceNumber}`,
    `<p>Enter this code on the receipt page to receive ${escapeHtml(sale.invoiceNumber)}:</p><h2 style="letter-spacing:4px">${code}</h2><p>It expires in 10 minutes.</p>`,
  );
}

export async function confirmInvoiceEmail(
  saleId: string,
  email: string,
  code: string,
): Promise<void> {
  const sale = await getSale(saleId);
  if (!sale) throw new Error("Invoice not found");
  if (!isSalePaid(sale)) {
    throw new Error("Receipt is only available after a completed purchase");
  }
  const to = email.trim().toLowerCase();
  const cleanCode = code.trim();
  if (!cleanCode) throw new Error("Enter the 6-digit code");
  await ensureSaleTables();
  const sql = await getSql();
  const rows = (await sql`
    SELECT * FROM sale_email_otps
    WHERE sale_id = ${sale.id} AND email = ${to} AND expires_at > now()
    ORDER BY created_at DESC
    LIMIT 1
  `) as Array<{ id: string; code_hash: string; attempts: number }>;
  const otp = rows[0];
  if (!otp) throw new Error("Code expired — request a new one");
  if (otp.attempts >= 5) throw new Error("Too many tries — request a new code");
  if (otp.code_hash !== hashCode(cleanCode)) {
    await sql`UPDATE sale_email_otps SET attempts = attempts + 1 WHERE id = ${otp.id}`;
    throw new Error("Wrong code");
  }
  await sql`DELETE FROM sale_email_otps WHERE id = ${otp.id}`;
  await sql`
    UPDATE sale_records SET
      customer_email = COALESCE(customer_email, ${to}),
      email_verified_at = now()
    WHERE id = ${sale.id}
  `;
  const fresh = (await getSale(sale.id)) || sale;
  await sendEmail(
    to,
    `Official Receipt ${fresh.invoiceNumber} · ${fresh.productName}`,
    renderInvoiceHtml(fresh, "customer"),
  );
}
