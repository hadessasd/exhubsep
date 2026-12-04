/**
 * Server-side identity checks — SERVER-ONLY.
 *
 * Identity always comes from the Better Auth session (cookie, or bearer token
 * in the live-preview iframe) verified on the server. Request bodies, query
 * strings and custom headers are never trusted for identity or admin rights.
 */
import { auth } from "@/lib/auth/server";
import { isAdminEmail } from "@/lib/admin-lock";
import { getSessionUser } from "@/lib/auth/verify.server";
import { HttpError } from "./http";

export type SessionUser = { id: string; email: string | null; emailVerified: boolean };

/** For server ROUTES (raw Request). */
export async function getRequestUser(request: Request): Promise<SessionUser | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return null;
  return {
    id: session.user.id,
    email: session.user.email ?? null,
    emailVerified: Boolean(session.user.emailVerified),
  };
}

export async function requireRequestUser(request: Request): Promise<SessionUser> {
  const u = await getRequestUser(request);
  if (!u) throw new HttpError(401, "Sign in required");
  return u;
}

export async function requireRequestAdmin(request: Request): Promise<SessionUser> {
  const u = await requireRequestUser(request);
  if (!isAdminEmail(u.email)) throw new HttpError(403, "Admin only");
  return u;
}

/** For server FUNCTIONS (uses the request in async context + optional bearer). */
export async function getFnUser(bearerToken?: string): Promise<SessionUser | null> {
  const u = await getSessionUser(bearerToken);
  if (!u) return null;
  // getSessionUser doesn't expose emailVerified; look it up (cheap, PK).
  const { getSql } = await import("@/lib/db");
  const sql = await getSql();
  const rows = (await sql`SELECT "emailVerified" AS v FROM "user" WHERE id = ${u.id} LIMIT 1`) as Array<{
    v: boolean;
  }>;
  return { id: u.id, email: u.email, emailVerified: Boolean(rows[0]?.v) };
}

export async function requireFnUser(bearerToken?: string): Promise<SessionUser> {
  const u = await getFnUser(bearerToken);
  if (!u) throw new HttpError(401, "Sign in required");
  return u;
}

export async function requireFnAdmin(bearerToken?: string): Promise<SessionUser> {
  const u = await requireFnUser(bearerToken);
  if (!isAdminEmail(u.email)) throw new HttpError(403, "Admin only");
  return u;
}

export { isAdminEmail };
