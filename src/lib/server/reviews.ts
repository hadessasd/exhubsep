/** Verified-buyer reviews. No seeded / fake data anywhere. SERVER-ONLY. */
import { randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";
import type { Tier } from "@/lib/core/payments";
import { HttpError } from "./http";

export type Review = {
  id: string;
  tier: Tier;
  rating: number;
  displayName: string;
  body: string;
  status: "pending" | "approved" | "hidden";
  createdAt: string;
  userEmail?: string | null;
};

function rowToReview(r: Record<string, unknown>, withEmail = false): Review {
  return {
    id: String(r.id),
    tier: r.tier as Tier,
    rating: Number(r.rating),
    displayName: String(r.display_name),
    body: String(r.body),
    status: r.status as Review["status"],
    createdAt: new Date(r.created_at as string).toISOString(),
    ...(withEmail ? { userEmail: (r.user_email as string) ?? null } : {}),
  };
}

export async function listPublicReviews(): Promise<{ reviews: Review[]; count: number; average: number | null }> {
  const sql = await getSql();
  const rows = (await sql`
    SELECT id, tier, rating, display_name, body, status, created_at
      FROM reviews WHERE status = 'approved' ORDER BY created_at DESC LIMIT 24
  `) as Array<Record<string, unknown>>;
  const [agg] = (await sql`
    SELECT COUNT(*)::int AS c, AVG(rating)::float AS a FROM reviews WHERE status = 'approved'
  `) as Array<{ c: number; a: number | null }>;
  return {
    reviews: rows.map((r) => rowToReview(r)),
    count: Number(agg?.c ?? 0),
    average: agg?.a != null ? Math.round(Number(agg.a) * 10) / 10 : null,
  };
}

export async function getMyReview(userId: string): Promise<Review | null> {
  const sql = await getSql();
  const rows = (await sql`SELECT * FROM reviews WHERE user_id = ${userId} LIMIT 1`) as Array<Record<string, unknown>>;
  return rows[0] ? rowToReview(rows[0]) : null;
}

/** Only a buyer with a PAID order can review; one review per account (edit resets to pending). */
export async function upsertMyReview(input: {
  userId: string;
  rating: number;
  displayName: string;
  body: string;
}): Promise<Review> {
  const sql = await getSql();
  const orders = (await sql`
    SELECT id, tier FROM prep_orders WHERE user_id = ${input.userId} AND status = 'paid' AND tier IS NOT NULL
     ORDER BY paid_at DESC NULLS LAST LIMIT 1
  `) as Array<{ id: string; tier: Tier }>;
  if (!orders[0]) throw new HttpError(403, "Only students with a paid package can leave a review");
  await sql`
    INSERT INTO reviews (id, user_id, order_id, tier, rating, display_name, body, status)
    VALUES (${`rv_${randomBytes(10).toString("hex")}`}, ${input.userId}, ${orders[0].id}, ${orders[0].tier},
            ${input.rating}, ${input.displayName}, ${input.body}, 'pending')
    ON CONFLICT (user_id) DO UPDATE SET
      rating = EXCLUDED.rating, display_name = EXCLUDED.display_name, body = EXCLUDED.body,
      order_id = EXCLUDED.order_id, tier = EXCLUDED.tier, status = 'pending', updated_at = now()
  `;
  return (await getMyReview(input.userId))!;
}

export async function adminListReviews(): Promise<Review[]> {
  const sql = await getSql();
  const rows = (await sql`
    SELECT r.*, u.email AS user_email FROM reviews r LEFT JOIN "user" u ON u.id = r.user_id
     ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 300
  `) as Array<Record<string, unknown>>;
  return rows.map((r) => rowToReview(r, true));
}

export async function adminSetReviewStatus(id: string, status: Review["status"]): Promise<void> {
  const sql = await getSql();
  const res = (await sql`UPDATE reviews SET status = ${status}, updated_at = now() WHERE id = ${id} RETURNING id`) as unknown[];
  if (!res.length) throw new HttpError(404, "Review not found");
}

export async function adminDeleteReview(id: string): Promise<void> {
  const sql = await getSql();
  await sql`DELETE FROM reviews WHERE id = ${id}`;
}
