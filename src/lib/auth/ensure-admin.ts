/**
 * Optional admin bootstrap — SERVER-ONLY.
 *
 * The previous version created the admin with a password hard-coded in the
 * repository (anyone with the source could sign in as admin). Now:
 *
 * - Nothing happens unless ADMIN_INITIAL_PASSWORD (≥ 12 chars) is set.
 * - If the admin account does not exist it is created with that password.
 * - If ADMIN_PASSWORD_RESET=1 the existing admin's password is replaced and
 *   all of its sessions are revoked (use once to recover from a leak, then
 *   unset the variable).
 */
import { getAdminEmail } from "@/lib/admin-lock";
import { ensureDbReady, getSql } from "@/lib/db";

let started = false;

export async function ensureAdminAccount(): Promise<void> {
  if (started) return;
  started = true;
  const password = process.env.ADMIN_INITIAL_PASSWORD?.trim() ?? "";
  if (!password) return;
  if (password.length < 12) {
    console.warn("[examhub] ADMIN_INITIAL_PASSWORD ignored: must be at least 12 characters");
    return;
  }
  const email = getAdminEmail();
  try {
    await ensureDbReady();
    const sql = await getSql();
    const rows = (await sql`
      SELECT id FROM "user" WHERE lower(email) = ${email} LIMIT 1
    `) as Array<{ id: string }>;
    const { auth } = await import("./server");

    if (!rows[0]?.id) {
      // Server-side call (no HTTP request) — allowed past the sign-up guard.
      await auth.api.signUpEmail({ body: { email, password, name: "ExamHub Admin" } });
      console.log("[examhub] admin account created from ADMIN_INITIAL_PASSWORD");
      return;
    }
    if (process.env.ADMIN_PASSWORD_RESET === "1") {
      const ctx = await auth.$context;
      const hash = await ctx.password.hash(password);
      const accounts = await ctx.internalAdapter.findAccounts(rows[0].id);
      const cred = accounts.find((a) => a.providerId === "credential");
      if (cred) await ctx.internalAdapter.updatePassword(rows[0].id, hash);
      else
        await ctx.internalAdapter.linkAccount({
          userId: rows[0].id,
          providerId: "credential",
          accountId: rows[0].id,
          password: hash,
        });
      await ctx.internalAdapter.deleteUserSessions(rows[0].id);
      console.log("[examhub] admin password reset and sessions revoked");
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/already|exist|unique|duplicate/i.test(msg)) {
      console.warn("[examhub] admin bootstrap failed:", msg);
    }
  }
}
