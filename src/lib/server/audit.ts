/** Append-only admin audit log — SERVER-ONLY. */
import { randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";
import type { SessionUser } from "./guard";

export async function audit(
  actor: SessionUser | null,
  action: string,
  target: string | null,
  details?: Record<string, unknown>,
  ip?: string | null,
): Promise<void> {
  try {
    const sql = await getSql();
    await sql`
      INSERT INTO admin_audit_log (id, actor_user_id, actor_email, action, target, details_json, ip)
      VALUES (${`al_${randomBytes(10).toString("hex")}`}, ${actor?.id ?? null}, ${actor?.email ?? null},
              ${action}, ${target}, ${details ? JSON.stringify(details).slice(0, 4000) : null}, ${ip ?? null})
    `;
  } catch (err) {
    console.error("[audit] failed to write", action, err);
  }
}

export async function listAudit(limit = 100) {
  const sql = await getSql();
  const rows = (await sql.query(
    `SELECT id, actor_email, action, target, details_json, ip, created_at
       FROM admin_audit_log ORDER BY created_at DESC LIMIT $1`,
    [Math.max(1, Math.min(500, limit))],
  )) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    actorEmail: (r.actor_email as string) ?? null,
    action: String(r.action),
    target: (r.target as string) ?? null,
    details: (r.details_json as string) ?? null,
    ip: (r.ip as string) ?? null,
    createdAt: new Date(r.created_at as string).toISOString(),
  }));
}
