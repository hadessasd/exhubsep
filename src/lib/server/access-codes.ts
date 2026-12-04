/**
 * Website-only access codes. Redeemed by a signed-in user; one-time use;
 * bound to that account. SERVER-ONLY.
 *
 * No machine binding, no desktop licensing, no external verify/activate API.
 */
import { randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";
import {
  DUMMY_CODE_HASH,
  decryptAccessCode,
  encryptAccessCode,
  generateAccessCode,
  hashAccessCode,
  hashesEqual,
  maskAccessCode,
  normalizeAccessCode,
} from "@/lib/core/access-code";
import { isTier, type Tier } from "@/lib/core/payments";
import { HttpError } from "./http";

export type AccessCodeStatus = "unused" | "redeemed" | "revoked";

export type AccessCodeRow = {
  id: string;
  mask: string;
  tier: Tier;
  status: AccessCodeStatus;
  redeemedBy: string | null;
  redeemedEmail: string | null;
  redeemedAt: string | null;
  batchId: string;
  createdAt: string;
  createdBy: string | null;
};

export type AccessCodeExport = {
  code: string | null;
  tier: Tier;
  status: AccessCodeStatus;
  redeemedBy: string | null;
  redeemedAt: string | null;
  createdAt: string;
};

const MAX_BATCH = 200;
const MAX_UNUSED = 5000;

export function accessCodeSecret(): string {
  const s = process.env.ACCESS_CODE_SECRET?.trim() || process.env.BETTER_AUTH_SECRET?.trim();
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV === "production") {
    throw new HttpError(503, "Access codes are not configured (set ACCESS_CODE_SECRET or BETTER_AUTH_SECRET)");
  }
  return "dev-only-access-code-secret-not-for-production";
}

function newId(prefix: string) {
  return `${prefix}_${randomBytes(10).toString("hex")}`;
}

function iso(v: unknown): string | null {
  return v ? new Date(v as string).toISOString() : null;
}

function row(r: Record<string, unknown>, mask: string): AccessCodeRow {
  return {
    id: String(r.id),
    mask,
    tier: r.tier as Tier,
    status: String(r.status) as AccessCodeStatus,
    redeemedBy: (r.redeemed_by as string) ?? null,
    redeemedEmail: (r.redeemed_email as string) ?? null,
    redeemedAt: iso(r.redeemed_at),
    batchId: String(r.batch_id),
    createdAt: iso(r.created_at) ?? new Date(0).toISOString(),
    createdBy: (r.created_by as string) ?? null,
  };
}

export async function generateBatch(
  tier: Tier,
  count: number,
  createdBy: string,
): Promise<{ batchId: string; codes: string[] }> {
  if (!isTier(tier)) throw new HttpError(400, "Unknown package");
  const n = Math.floor(count);
  if (!Number.isFinite(n) || n < 1 || n > MAX_BATCH) {
    throw new HttpError(400, `Generate between 1 and ${MAX_BATCH} codes at a time`);
  }
  const sql = await getSql();
  const [{ c }] = (await sql`SELECT COUNT(*)::int AS c FROM access_codes WHERE status = 'unused'`) as Array<{
    c: number;
  }>;
  if (c + n > MAX_UNUSED) throw new HttpError(400, `Too many unused codes (max ${MAX_UNUSED}). Revoke some first.`);

  const secret = accessCodeSecret();
  const batchId = newId("batch");
  const codes: string[] = [];
  const seen = new Set<string>();
  while (codes.length < n) {
    const code = generateAccessCode();
    const hash = hashAccessCode(code);
    if (seen.has(hash)) continue;
    seen.add(hash);
    codes.push(code);
  }
  for (const code of codes) {
    const hash = hashAccessCode(code);
    const enc = encryptAccessCode(code, secret);
    await sql`
      INSERT INTO access_codes (id, code_hash, code_enc, tier, status, batch_id, created_by)
      VALUES (${newId("ac")}, ${hash}, ${enc}, ${tier}, 'unused', ${batchId}, ${createdBy})
    `;
  }
  return { batchId, codes };
}

export async function listAccessCodes(opts: {
  q?: string;
  status?: string;
  tier?: string;
  limit?: number;
}): Promise<AccessCodeRow[]> {
  const sql = await getSql();
  const where: string[] = [];
  const params: unknown[] = [];
  if (opts.status && ["unused", "redeemed", "revoked"].includes(opts.status)) {
    params.push(opts.status);
    where.push(`c.status = $${params.length}`);
  }
  if (opts.tier && isTier(opts.tier)) {
    params.push(opts.tier);
    where.push(`c.tier = $${params.length}`);
  }
  if (opts.q) {
    const q = opts.q.trim().toLowerCase();
    params.push(`%${q.replace(/[%_\\]/g, (ch) => `\\${ch}`)}%`);
    where.push(
      `(lower(coalesce(u.email,'')) LIKE $${params.length} OR c.id LIKE $${params.length} OR c.batch_id LIKE $${params.length})`,
    );
  }
  params.push(Math.max(1, Math.min(1000, opts.limit ?? 300)));
  const rows = (await sql.query(
    `SELECT c.*, u.email AS redeemed_email
       FROM access_codes c LEFT JOIN "user" u ON u.id = c.redeemed_by
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY c.created_at DESC LIMIT $${params.length}`,
    params,
  )) as Array<Record<string, unknown>>;
  const secret = accessCodeSecret();
  return rows.map((r) => {
    const plain = decryptAccessCode(String(r.code_enc), secret);
    return row(r, plain ? maskAccessCode(plain) : "EH-••••-••••-••••");
  });
}

export async function revokeAccessCode(id: string, revokedBy: string): Promise<AccessCodeRow | null> {
  if (!/^ac_[a-f0-9]{20}$/.test(id)) throw new HttpError(400, "Unknown code");
  const sql = await getSql();
  const cur = (await sql`SELECT * FROM access_codes WHERE id = ${id} LIMIT 1`) as Array<Record<string, unknown>>;
  if (!cur[0]) return null;
  if (cur[0].status === "redeemed") throw new HttpError(400, "This code was already redeemed and can't be revoked");
  await sql`
    UPDATE access_codes SET status = 'revoked', revoked_at = now(), revoked_by = ${revokedBy}
     WHERE id = ${id} AND status = 'unused'
  `;
  const rows = (await sql`
    SELECT c.*, u.email AS redeemed_email FROM access_codes c
    LEFT JOIN "user" u ON u.id = c.redeemed_by WHERE c.id = ${id}
  `) as Array<Record<string, unknown>>;
  const secret = accessCodeSecret();
  const r = rows[0]!;
  const plain = decryptAccessCode(String(r.code_enc), secret);
  return row(r, plain ? maskAccessCode(plain) : "EH-••••-••••-••••");
}

export async function exportAccessCodes(): Promise<AccessCodeExport[]> {
  const sql = await getSql();
  const rows = (await sql`
    SELECT c.code_enc, c.tier, c.status, u.email AS redeemed_email, c.redeemed_at, c.created_at
      FROM access_codes c LEFT JOIN "user" u ON u.id = c.redeemed_by
     ORDER BY c.created_at ASC
  `) as Array<Record<string, unknown>>;
  const secret = accessCodeSecret();
  return rows.map((r) => ({
    code: decryptAccessCode(String(r.code_enc), secret),
    tier: r.tier as Tier,
    status: String(r.status) as AccessCodeStatus,
    redeemedBy: (r.redeemed_email as string) ?? null,
    redeemedAt: iso(r.redeemed_at),
    createdAt: iso(r.created_at) ?? new Date(0).toISOString(),
  }));
}

/**
 * Redeem a code for `userId`. One-time, bound to this account.
 * Uses a hash lookup plus a constant-time compare (including a dummy compare
 * on a miss) so existence isn't leaked by early returns in the compare itself.
 */
export async function redeemAccessCode(
  rawCode: string,
  user: { id: string; email: string | null },
): Promise<{ tier: Tier; orderId: string }> {
  const normalized = normalizeAccessCode(rawCode);
  // Always hash something so a malformed code takes a similar path.
  const hash = hashAccessCode(normalized ?? "EH-0000-0000-0000");
  const sql = await getSql();

  const rows = (await sql`SELECT * FROM access_codes WHERE code_hash = ${hash} LIMIT 1`) as Array<
    Record<string, unknown>
  >;
  const found = rows[0];
  const storedHash = found ? String(found.code_hash) : DUMMY_CODE_HASH;
  const match = hashesEqual(hash, storedHash) && !!found;

  if (!normalized || !match) throw new HttpError(400, "This code is not valid");
  const status = String(found.status);
  if (status === "revoked") throw new HttpError(400, "This code is not valid");
  if (status === "redeemed") {
    if (found.redeemed_by === user.id) throw new HttpError(400, "You already redeemed this code");
    throw new HttpError(400, "This code is not valid");
  }

  const tier = found.tier;
  if (!isTier(tier)) throw new HttpError(400, "This code is not valid");

  const { priceMap } = await import("./packages");
  const prices = await priceMap();
  const amount = prices[tier];
  const orderId = `ord_${randomBytes(10).toString("hex")}`;

  // Claim first (one-time). If a concurrent redeem wins, this update matches 0 rows.
  const claimed = (await sql`
    UPDATE access_codes
       SET status = 'redeemed', redeemed_by = ${user.id}, redeemed_at = now(), order_id = ${orderId}
     WHERE id = ${String(found.id)} AND status = 'unused'
     RETURNING id
  `) as Array<{ id: string }>;
  if (!claimed[0]) throw new HttpError(409, "This code is not valid");

  await sql`
    INSERT INTO prep_orders (id, tier, status, source, user_id, customer_email, amount_cents, currency, admin_note, paid_at)
    VALUES (
      ${orderId}, ${tier}, 'paid', 'code', ${user.id}, ${(user.email ?? '').toLowerCase()},
      ${amount}, 'usd', ${"Redeemed access code"}, now()
    )
  `;
  return { tier, orderId };
}
