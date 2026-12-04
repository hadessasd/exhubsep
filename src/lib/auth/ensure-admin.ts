/**
 * Ensures the locked admin account exists.
 * Never seeds a password from source. Set ADMIN_BOOTSTRAP_PASSWORD (12+ chars)
 * only for the first boot of an empty database, then remove it and rotate.
 */
import { LOCKED_ADMIN_EMAIL } from "@/lib/admin-lock";
import { ensureDbReady, getSql } from "@/lib/db";

const ADMIN_NAME = "ExamHub Admin";

let started = false;

export async function ensureAdminAccount(): Promise<void> {
  if (started) return;
  started = true;
  try {
    await ensureDbReady();
    const sql = await getSql();
    const rows = (await sql`
      SELECT id FROM "user" WHERE lower(email) = ${LOCKED_ADMIN_EMAIL}
      LIMIT 1
    `) as Array<{ id: string }>;

    if (rows[0]?.id) return;

    const bootstrap = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim() || "";
    if (bootstrap.length < 12) {
      console.warn(
        "[examhub] locked admin account is missing. Set ADMIN_BOOTSTRAP_PASSWORD (12+ characters) once to create it, then change the password and unset the env var.",
      );
      return;
    }

    const { auth } = await import("./server");
    const res = await auth.api.signUpEmail({
      body: {
        email: LOCKED_ADMIN_EMAIL,
        password: bootstrap,
        name: ADMIN_NAME,
      },
    });
    if (!res) {
      console.warn("[examhub] admin seed: no response from signUpEmail");
    } else {
      console.log(
        "[examhub] admin account created from ADMIN_BOOTSTRAP_PASSWORD. Change the password and unset that env var.",
      );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/already|exist|unique|duplicate/i.test(msg)) {
      console.warn("[examhub] admin seed failed:", msg);
    }
  }
}

if (typeof window === "undefined") {
  void ensureAdminAccount();
}
