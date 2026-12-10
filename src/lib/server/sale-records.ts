/**
 * Checkout acceptance, Bluenest invoice, and delivery record.
 * Customer invoices omit IP and auth codes. Admin evidence includes them.
 */
import { createHash, randomBytes, randomInt } from "node:crypto";
import { getSql } from "@/lib/db";
import { TERMS_VERSION, termsPlainText } from "@/lib/terms";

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
    await sql.query(
      `CREATE INDEX IF NOT EXISTS sale_records_session_idx ON sale_records (session_id)`,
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
  return {
    id: String(r.id),
    invoiceNumber: String(r.invoice_number),
    termsVersion: String(r.terms_version),
    termsText: String(r.terms_text ?? ""),
    acceptedAt: iso(r.accepted_at) || new Date().toISOString(),
    ip: (r.ip as string) ?? null,
    userAgent: (r.user_agent as string) ?? null,
    productKey: String(r.product_key),
    productName: String(r.product_name),
    amountCents: Number(r.amount_cents ?? 0),
    currency: String(r.currency ?? "usd"),
    customerEmail: (r.customer_email as string) ?? null,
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
  await sql`
    INSERT INTO sale_records (
      id, invoice_number, terms_version, terms_text, accepted_at, ip, user_agent,
      product_key, product_name, amount_cents, currency, status, simulated
    ) VALUES (
      ${id}, ${number}, ${TERMS_VERSION}, ${termsPlainText()}, ${acceptedAt},
      ${input.ip ?? null}, ${(input.userAgent || "").slice(0, 400) || null},
      ${input.productKey.trim()}, ${input.productName.trim().slice(0, 160)},
      ${Math.max(0, Math.round(input.amountCents))}, ${input.currency || "usd"},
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

export async function attachSalePayment(input: {
  saleId?: string | null;
  sessionId: string;
  paymentIntent?: string | null;
  chargeId?: string | null;
  stripeInvoiceId?: string | null;
  subscriptionId?: string | null;
  customerId?: string | null;
  customerEmail?: string | null;
  amountCents?: number;
}): Promise<void> {
  if (!input.saleId && !input.sessionId) return;
  await ensureSaleTables();
  const sql = await getSql();
  const paidAt = new Date().toISOString();
  if (input.saleId) {
    await sql`
      UPDATE sale_records SET
        session_id = ${input.sessionId},
        payment_intent = COALESCE(${input.paymentIntent ?? null}, payment_intent),
        charge_id = COALESCE(${input.chargeId ?? null}, charge_id),
        stripe_invoice_id = COALESCE(${input.stripeInvoiceId ?? null}, stripe_invoice_id),
        subscription_id = COALESCE(${input.subscriptionId ?? null}, subscription_id),
        customer_id = COALESCE(${input.customerId ?? null}, customer_id),
        customer_email = COALESCE(${input.customerEmail ?? null}, customer_email),
        amount_cents = CASE WHEN ${input.amountCents ?? 0} > 0 THEN ${input.amountCents ?? 0} ELSE amount_cents END,
        status = CASE WHEN status = 'delivered' THEN status ELSE 'paid' END,
        paid_at = COALESCE(paid_at, ${paidAt})
      WHERE id = ${input.saleId}
    `;
    return;
  }
  await sql`
    UPDATE sale_records SET
      payment_intent = COALESCE(${input.paymentIntent ?? null}, payment_intent),
      charge_id = COALESCE(${input.chargeId ?? null}, charge_id),
      customer_email = COALESCE(${input.customerEmail ?? null}, customer_email),
      paid_at = COALESCE(paid_at, ${paidAt}),
      status = CASE WHEN status = 'delivered' THEN status ELSE 'paid' END
    WHERE session_id = ${input.sessionId}
  `;
}

export async function markSaleDelivered(input: {
  sessionId?: string | null;
  saleId?: string | null;
  summary: string;
}): Promise<void> {
  await ensureSaleTables();
  const sql = await getSql();
  const at = new Date().toISOString();
  const summary = input.summary.trim().slice(0, 2000);
  if (!summary) return;
  if (input.saleId) {
    await sql`
      UPDATE sale_records SET
        delivered_at = COALESCE(delivered_at, ${at}),
        delivery_summary = COALESCE(delivery_summary, ${summary}),
        status = 'delivered'
      WHERE id = ${input.saleId} AND delivered_at IS NULL
    `;
  }
  if (input.sessionId) {
    await sql`
      UPDATE sale_records SET
        delivered_at = COALESCE(delivered_at, ${at}),
        delivery_summary = COALESCE(delivery_summary, ${summary}),
        status = 'delivered'
      WHERE session_id = ${input.sessionId} AND delivered_at IS NULL
    `;
  }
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
      s.customerEmail,
      s.productKey,
      s.productName,
      s.sessionId,
      s.paymentIntent,
      s.chargeId,
      s.stripeInvoiceId,
      s.subscriptionId,
      s.customerId,
      s.ip,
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
  return `${d.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC")} (${d.toLocaleString()})`;
}

export function renderInvoiceHtml(sale: SaleRecord, mode: "customer" | "evidence"): string {
  const evidence = mode === "evidence";
  const rows = [
    ["Invoice", sale.invoiceNumber],
    ["Product", `${sale.productName} (${sale.productKey})`],
    ["Amount", money(sale.amountCents, sale.currency)],
    ["Terms accepted", when(sale.acceptedAt)],
    ["Terms version", sale.termsVersion],
    ["Paid", when(sale.paidAt)],
    ["Delivered", when(sale.deliveredAt)],
    ["Status", sale.status],
    ["Customer email", sale.customerEmail || "—"],
  ];
  if (evidence) {
    rows.push(
      ["Checkout session", sale.sessionId || "—"],
      ["Transaction (payment intent)", sale.paymentIntent || "—"],
      ["Charge", sale.chargeId || "—"],
      ["Stripe invoice", sale.stripeInvoiceId || "—"],
      ["Subscription", sale.subscriptionId || "—"],
      ["Stripe customer", sale.customerId || "—"],
      ["IP address", sale.ip || "—"],
      ["Browser", sale.userAgent || "—"],
      ["Record id", sale.id],
      ["Simulated test", sale.simulated ? "yes — not a live charge" : "no"],
    );
  }
  const body = rows
    .map(
      ([k, v]) =>
        `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`,
    )
    .join("");
  const delivery = sale.deliverySummary
    ? `<h2>Delivery</h2><p>${escapeHtml(sale.deliverySummary)}</p>`
    : `<h2>Delivery</h2><p>Not delivered yet.</p>`;
  const terms = evidence
    ? `<h2>Accepted terms</h2><pre>${escapeHtml(sale.termsText)}</pre>`
    : `<p class="note">You accepted the Bluenest terms of sale (version ${escapeHtml(sale.termsVersion)}) before payment. Refund requests go through the seller. This is a digital product.</p>`;
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(sale.invoiceNumber)} · Bluenest</title>
<style>
  body { font-family: Georgia, "Times New Roman", serif; color: #142033; margin: 0; background: #f4f7fb; }
  main { max-width: 760px; margin: 24px auto; background: #fff; border: 1px solid #d5deea; padding: 36px 40px; }
  .brand { font-family: "Avenir Next", Gill Sans, sans-serif; letter-spacing: 0.18em; font-size: 13px; color: #1d4e89; margin: 0; }
  h1 { font-family: "Avenir Next", Gill Sans, sans-serif; font-size: 28px; margin: 6px 0 4px; }
  .sub { color: #5c6b80; margin: 0 0 20px; font-family: "Avenir Next", Gill Sans, sans-serif; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; vertical-align: top; padding: 8px 0; border-bottom: 1px solid #e6edf5; font-size: 14px; }
  th { width: 220px; color: #5c6b80; font-weight: 600; font-family: "Avenir Next", Gill Sans, sans-serif; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
  h2 { font-family: "Avenir Next", Gill Sans, sans-serif; font-size: 15px; margin: 22px 0 8px; }
  pre { white-space: pre-wrap; font-family: Georgia, serif; font-size: 13px; line-height: 1.45; background: #f7fafc; padding: 12px; }
  .note { font-size: 13px; color: #3d4c63; line-height: 1.5; }
  @media print { body { background: #fff; } main { border: 0; margin: 0; } }
</style>
</head>
<body>
<main>
  <p class="brand">BLUENEST</p>
  <h1>${evidence ? "Payment & delivery record" : "Invoice"}</h1>
  <p class="sub">${escapeHtml(sale.invoiceNumber)}${sale.simulated ? " · test record" : ""}</p>
  <table>${body}</table>
  ${delivery}
  ${terms}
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
  if (!sale.paidAt && !sale.simulated) throw new Error("Invoice is available after payment");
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
    "Your Bluenest code",
    `<p>Your code is <strong style="font-size:20px;letter-spacing:0.2em">${code}</strong></p><p>It expires in 10 minutes. This email is only the code.</p>`,
  );
}

export async function confirmInvoiceEmail(saleId: string, email: string, code: string): Promise<void> {
  const sale = await getSale(saleId);
  if (!sale) throw new Error("Invoice not found");
  const to = email.trim().toLowerCase();
  const pin = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(pin)) throw new Error("Enter the 6-digit code");
  await ensureSaleTables();
  const sql = await getSql();
  const rows = (await sql`
    SELECT * FROM sale_email_otps
    WHERE sale_id = ${sale.id} AND email = ${to} AND expires_at > now()
    ORDER BY created_at DESC LIMIT 1
  `) as Array<Record<string, unknown>>;
  const row = rows[0];
  if (!row) throw new Error("Code expired. Request a new one.");
  const attempts = Number(row.attempts ?? 0);
  if (attempts >= 5) throw new Error("Too many tries. Request a new code.");
  if (hashCode(pin) !== String(row.code_hash)) {
    await sql`UPDATE sale_email_otps SET attempts = attempts + 1 WHERE id = ${String(row.id)}`;
    throw new Error("That code does not match");
  }
  await sql`
    UPDATE sale_records SET customer_email = ${to}, email_verified_at = now() WHERE id = ${sale.id}
  `;
  const fresh = await getSale(sale.id);
  await sendEmail(
    to,
    `Invoice ${sale.invoiceNumber}`,
    renderInvoiceHtml(fresh || sale, "customer"),
  );
}
