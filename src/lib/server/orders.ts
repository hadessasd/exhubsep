/** Package orders: Stripe → prep_orders, account linking, admin changes. SERVER-ONLY. */
import { randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";
import {
  isTier,
  parseClientReferenceId,
  resolveCheckout,
  type Tier,
} from "@/lib/core/payments";
import { HttpError } from "./http";

export type OrderStatus = "pending" | "paid" | "needs_review" | "refunded" | "revoked" | "failed";
export const ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "paid",
  "needs_review",
  "refunded",
  "revoked",
  "failed",
];

export type Order = {
  id: string;
  tier: Tier | null;
  status: OrderStatus;
  source: "stripe" | "admin" | "code";
  userId: string | null;
  userEmail: string | null;
  customerEmail: string | null;
  stripeSessionId: string | null;
  amountCents: number;
  currency: string;
  adminNote: string | null;
  paidAt: string | null;
  createdAt: string;
};

function newId() {
  return `ord_${randomBytes(10).toString("hex")}`;
}

function iso(v: unknown): string | null {
  return v ? new Date(v as string).toISOString() : null;
}

function rowToOrder(r: Record<string, unknown>): Order {
  return {
    id: String(r.id),
    tier: isTier(r.tier) ? r.tier : null,
    status: String(r.status) as OrderStatus,
    source: String(r.source) as "stripe" | "admin" | "code",
    userId: (r.user_id as string) ?? null,
    userEmail: (r.user_email as string) ?? null,
    customerEmail: (r.customer_email as string) ?? null,
    stripeSessionId: (r.stripe_session_id as string) ?? null,
    amountCents: Number(r.amount_cents ?? 0),
    currency: String(r.currency ?? "usd"),
    adminNote: (r.admin_note as string) ?? null,
    paidAt: iso(r.paid_at),
    createdAt: iso(r.created_at) ?? new Date(0).toISOString(),
  };
}

const SELECT_ORDER = `
  SELECT o.*, u.email AS user_email
    FROM prep_orders o LEFT JOIN "user" u ON u.id = o.user_id`;

export type StripeSessionLike = {
  id: string;
  payment_status?: string | null;
  amount_subtotal?: number | null;
  amount_total?: number | null;
  currency?: string | null;
  client_reference_id?: string | null;
  payment_intent?: string | { id: string } | null;
  customer_details?: { email?: string | null } | null;
  customer_email?: string | null;
};

/**
 * Idempotently record a Checkout Session. Safe to call many times (webhook
 * retries, success-page verification): keyed on the unique session id, never
 * downgrades a refunded/revoked order, never re-links to another user.
 */
export async function recordCheckoutSession(s: StripeSessionLike): Promise<Order> {
  const sql = await getSql();
  const { priceMap } = await import("./packages");
  const prices = await priceMap();
  const res = resolveCheckout({
    paymentStatus: s.payment_status,
    amountSubtotal: s.amount_subtotal,
    amountTotal: s.amount_total,
    currency: s.currency,
    clientReferenceId: s.client_reference_id,
  }, prices);
  const ref = parseClientReferenceId(s.client_reference_id);
  const email = (s.customer_details?.email || s.customer_email || "").trim().toLowerCase() || null;
  const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null;

  // Link to an account: the signed-in user id carried in client_reference_id
  // (set by /api/checkout when the buyer was signed in) if that user exists.
  let userId: string | null = null;
  if (ref.userId) {
    const u = (await sql`SELECT id FROM "user" WHERE id = ${ref.userId} LIMIT 1`) as Array<{ id: string }>;
    userId = u[0]?.id ?? null;
  }

  await sql`
    INSERT INTO prep_orders (
      id, tier, status, source, user_id, customer_email, stripe_session_id,
      stripe_payment_intent, client_reference_id, amount_cents, currency, admin_note, paid_at
    ) VALUES (
      ${newId()}, ${res.tier}, ${res.status}, 'stripe', ${userId}, ${email}, ${s.id},
      ${pi}, ${s.client_reference_id ?? null}, ${s.amount_total ?? 0}, ${(s.currency || "usd").toLowerCase()},
      ${res.note}, ${res.status === "paid" ? new Date().toISOString() : null}
    )
    ON CONFLICT (stripe_session_id) DO UPDATE SET
      -- only move forward: pending → paid/needs_review. Never undo refunds/revokes
      -- or an admin's manual decision.
      status = CASE
        WHEN prep_orders.status = 'pending' THEN EXCLUDED.status
        ELSE prep_orders.status END,
      tier = CASE
        WHEN prep_orders.status = 'pending' THEN EXCLUDED.tier
        ELSE prep_orders.tier END,
      paid_at = COALESCE(prep_orders.paid_at, EXCLUDED.paid_at),
      user_id = COALESCE(prep_orders.user_id, EXCLUDED.user_id),
      customer_email = COALESCE(prep_orders.customer_email, EXCLUDED.customer_email),
      stripe_payment_intent = COALESCE(prep_orders.stripe_payment_intent, EXCLUDED.stripe_payment_intent),
      admin_note = COALESCE(prep_orders.admin_note, EXCLUDED.admin_note),
      updated_at = now()
  `;
  const rows = (await sql.query(`${SELECT_ORDER} WHERE o.stripe_session_id = $1`, [s.id])) as Array<
    Record<string, unknown>
  >;
  return rowToOrder(rows[0]!);
}

export async function setStatusBySession(sessionId: string, status: OrderStatus): Promise<void> {
  const sql = await getSql();
  await sql`
    UPDATE prep_orders SET status = ${status}, updated_at = now()
     WHERE stripe_session_id = ${sessionId} AND status = 'pending'
  `;
}

export async function markRefundedByPaymentIntent(pi: string): Promise<void> {
  const sql = await getSql();
  await sql`
    UPDATE prep_orders SET status = 'refunded', updated_at = now()
     WHERE stripe_payment_intent = ${pi} AND status <> 'revoked'
  `;
}

export async function getOrderBySession(sessionId: string): Promise<Order | null> {
  const sql = await getSql();
  const rows = (await sql.query(`${SELECT_ORDER} WHERE o.stripe_session_id = $1`, [sessionId])) as Array<
    Record<string, unknown>
  >;
  return rows[0] ? rowToOrder(rows[0]) : null;
}

/** Fetch a session from Stripe's API (source of truth) and record it. */
export async function verifySessionWithStripe(sessionId: string): Promise<Order | null> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return getOrderBySession(sessionId);
  const Stripe = (await import("stripe")).default;
  const stripe = new Stripe(key);
  try {
    const s = await stripe.checkout.sessions.retrieve(sessionId);
    return recordCheckoutSession(s as unknown as StripeSessionLike);
  } catch {
    return getOrderBySession(sessionId);
  }
}

/**
 * Attach a checkout to the signed-in user. Possessing the session id (only
 * the buyer's browser receives it on the success redirect) is the proof.
 * An order already linked to a different account is never moved.
 */
export async function claimOrderBySession(sessionId: string, userId: string): Promise<Order> {
  const order = (await getOrderBySession(sessionId)) ?? (await verifySessionWithStripe(sessionId));
  if (!order) throw new HttpError(404, "We couldn't find that checkout yet — try again in a minute");
  if (order.userId && order.userId !== userId) {
    throw new HttpError(409, "This purchase is already linked to another account");
  }
  if (!order.userId) {
    const sql = await getSql();
    await sql`UPDATE prep_orders SET user_id = ${userId}, updated_at = now() WHERE id = ${order.id} AND user_id IS NULL`;
  }
  return (await getOrderBySession(sessionId))!;
}

/** Auto-link unclaimed orders by email — only for VERIFIED emails. */
export async function linkOrdersByVerifiedEmail(user: {
  id: string;
  email: string | null;
  emailVerified: boolean;
}): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const sql = await getSql();
  await sql`
    UPDATE prep_orders SET user_id = ${user.id}, updated_at = now()
     WHERE user_id IS NULL AND lower(customer_email) = ${user.email.toLowerCase()}
  `;
}

export async function listOrdersForUser(userId: string): Promise<Order[]> {
  const sql = await getSql();
  const rows = (await sql.query(`${SELECT_ORDER} WHERE o.user_id = $1 ORDER BY o.created_at DESC`, [
    userId,
  ])) as Array<Record<string, unknown>>;
  return rows.map(rowToOrder);
}

/** Tiers the user currently has access to (paid orders only). */
export async function paidTiersForUser(userId: string): Promise<Tier[]> {
  const sql = await getSql();
  const rows = (await sql`
    SELECT DISTINCT tier FROM prep_orders WHERE user_id = ${userId} AND status = 'paid' AND tier IS NOT NULL
  `) as Array<{ tier: string }>;
  return rows.map((r) => r.tier).filter(isTier);
}

// ── admin ────────────────────────────────────────────────────────────────

export async function adminListOrders(opts: { q?: string; status?: string; limit?: number }): Promise<Order[]> {
  const sql = await getSql();
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.status && (ORDER_STATUSES as string[]).includes(opts.status)) {
    params.push(opts.status);
    where.push(`o.status = $${params.length}`);
  }
  if (opts.q) {
    params.push(`%${opts.q.toLowerCase().replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
    where.push(
      `(lower(coalesce(o.customer_email,'')) LIKE $${params.length} OR lower(coalesce(u.email,'')) LIKE $${params.length} OR o.id LIKE $${params.length} OR lower(coalesce(o.stripe_session_id,'')) LIKE $${params.length})`,
    );
  }
  params.push(Math.max(1, Math.min(500, opts.limit ?? 200)));
  const rows = (await sql.query(
    `${SELECT_ORDER} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY o.created_at DESC LIMIT $${params.length}`,
    params,
  )) as Array<Record<string, unknown>>;
  return rows.map(rowToOrder);
}

export async function adminCreateOrder(input: { email: string; tier: Tier; note: string }): Promise<Order> {
  const sql = await getSql();
  const email = input.email.trim().toLowerCase();
  const u = (await sql`SELECT id FROM "user" WHERE lower(email) = ${email} LIMIT 1`) as Array<{ id: string }>;
  const id = newId();
  const { priceMap } = await import("./packages");
  const prices = await priceMap();
  await sql`
    INSERT INTO prep_orders (id, tier, status, source, user_id, customer_email, amount_cents, currency, admin_note, paid_at)
    VALUES (${id}, ${input.tier}, 'paid', 'admin', ${u[0]?.id ?? null}, ${email}, ${prices[input.tier]}, 'usd', ${input.note || null}, now())
  `;
  const rows = (await sql.query(`${SELECT_ORDER} WHERE o.id = $1`, [id])) as Array<Record<string, unknown>>;
  return rowToOrder(rows[0]!);
}

export async function adminUpdateOrder(input: {
  id: string;
  status?: OrderStatus;
  tier?: Tier;
  linkEmail?: string;
  note?: string;
}): Promise<{ before: Order; after: Order }> {
  const sql = await getSql();
  const cur = (await sql.query(`${SELECT_ORDER} WHERE o.id = $1`, [input.id])) as Array<Record<string, unknown>>;
  if (!cur[0]) throw new HttpError(404, "Order not found");
  const before = rowToOrder(cur[0]);
  let userId = before.userId;
  if (input.linkEmail !== undefined) {
    if (input.linkEmail === "") userId = null;
    else {
      const u = (await sql`SELECT id FROM "user" WHERE lower(email) = ${input.linkEmail.toLowerCase()} LIMIT 1`) as Array<{
        id: string;
      }>;
      if (!u[0]) throw new HttpError(404, "No account with that email — ask the buyer to sign up first");
      userId = u[0].id;
    }
  }
  const status = input.status ?? before.status;
  const tier = input.tier ?? before.tier;
  if (status === "paid" && !tier) throw new HttpError(400, "Pick a package before marking paid");
  await sql`
    UPDATE prep_orders SET
      status = ${status},
      tier = ${tier},
      user_id = ${userId},
      admin_note = ${input.note !== undefined ? input.note || null : before.adminNote},
      paid_at = CASE WHEN ${status}::text = 'paid' THEN COALESCE(paid_at, now()) ELSE paid_at END,
      updated_at = now()
    WHERE id = ${input.id}
  `;
  const rows = (await sql.query(`${SELECT_ORDER} WHERE o.id = $1`, [input.id])) as Array<Record<string, unknown>>;
  return { before, after: rowToOrder(rows[0]!) };
}

export async function adminStats() {
  const sql = await getSql();
  const [r] = (await sql`
    SELECT
      COUNT(*) FILTER (WHERE status = 'paid')::int AS paid,
      COUNT(*) FILTER (WHERE status = 'needs_review')::int AS review,
      COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
      COALESCE(SUM(amount_cents) FILTER (WHERE status = 'paid' AND source = 'stripe'), 0)::bigint AS revenue,
      COUNT(*) FILTER (WHERE status = 'paid' AND tier = 'standard')::int AS standard,
      COUNT(*) FILTER (WHERE status = 'paid' AND tier = 'pro')::int AS pro,
      COUNT(*) FILTER (WHERE status = 'paid' AND tier = 'premium')::int AS premium
    FROM prep_orders
  `) as Array<Record<string, number>>;
  const [rv] = (await sql`SELECT COUNT(*) FILTER (WHERE status = 'pending')::int AS c FROM reviews`) as Array<{
    c: number;
  }>;
  return {
    paid: Number(r?.paid ?? 0),
    needsReview: Number(r?.review ?? 0),
    pending: Number(r?.pending ?? 0),
    revenueCents: Number(r?.revenue ?? 0),
    byTier: { standard: Number(r?.standard ?? 0), pro: Number(r?.pro ?? 0), premium: Number(r?.premium ?? 0) },
    pendingReviews: Number(rv?.c ?? 0),
  };
}
