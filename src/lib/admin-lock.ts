/**
 * Admin identity — SERVER-ONLY (never import from client components).
 *
 * The admin is whoever is signed in (server-verified Better Auth session) with
 * this email. Set ADMIN_EMAIL in the server environment to change it; the
 * client can never supply or override it. Sign-up with this address over HTTP
 * is blocked in auth/server.ts, so nobody can "register as admin".
 */
const DEFAULT_ADMIN_EMAIL = "minjunnios@gmail.com";

export function getAdminEmail(): string {
  const fromEnv =
    typeof process !== "undefined" ? process.env.ADMIN_EMAIL?.trim().toLowerCase() : "";
  return fromEnv || DEFAULT_ADMIN_EMAIL;
}

/** Constant-time compare against the configured admin email. */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email || typeof email !== "string") return false;
  const a = email.trim().toLowerCase();
  const b = getAdminEmail();
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}
