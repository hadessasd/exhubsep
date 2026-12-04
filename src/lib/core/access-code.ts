/**
 * Website access-code helpers (pure + Node crypto). Unit-tested.
 *
 * These codes unlock a package on this website for the signed-in account
 * that redeems them. They are not machine licences.
 *
 * Storage model: SHA-256 hash for lookup/redemption, AES-256-GCM ciphertext
 * so the admin can export the plaintext list. The encryption key is derived
 * from ACCESS_CODE_SECRET (or BETTER_AUTH_SECRET). Rotating that secret
 * keeps redemption working (hashes are independent) but export of older
 * rows will fail to decrypt until the previous secret is used.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L
const HASH_PREFIX = "examhub-access-v1:";
const KEY_PREFIX = "examhub-access-codes-v1";

/** `EH-XXXX-XXXX-XXXX` (12 alphabet chars, ~60 bits). */
export function generateAccessCode(): string {
  let raw = "";
  // Rejection sampling so each alphabet char is equally likely.
  const cap = Math.floor(256 / ALPHABET.length) * ALPHABET.length;
  while (raw.length < 12) {
    const buf = randomBytes(16);
    for (const b of buf) {
      if (b < cap) {
        raw += ALPHABET[b % ALPHABET.length];
        if (raw.length === 12) break;
      }
    }
  }
  return `EH-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

/** Uppercase, strip spaces, keep dashes. */
export function normalizeAccessCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.toUpperCase().replace(/\s+/g, "").trim();
  if (!v || v.length > 40) return null;
  if (!/^EH-?[A-Z0-9]{4}-?[A-Z0-9]{4}-?[A-Z0-9]{4}$/.test(v)) return null;
  const compact = v.replace(/-/g, "");
  // EH + 12 chars
  return `EH-${compact.slice(2, 6)}-${compact.slice(6, 10)}-${compact.slice(10, 14)}`;
}

export function hashAccessCode(normalized: string): string {
  return createHash("sha256").update(HASH_PREFIX).update(normalized).digest("hex");
}

/** Compare two hex SHA-256 digests in constant time. */
export function hashesEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  const dummy = Buffer.alloc(32);
  if (left.length !== 32 || right.length !== 32) {
    timingSafeEqual(dummy, dummy);
    return false;
  }
  return timingSafeEqual(left, right);
}

/** Dummy hash used when a lookup misses, so the compare still runs. */
export const DUMMY_CODE_HASH = hashAccessCode("EH-0000-0000-0000");

function deriveKey(secret: string): Buffer {
  return createHash("sha256").update(KEY_PREFIX).update(secret).digest();
}

/** `v1.<iv>.<tag>.<ciphertext>` all base64url. */
export function encryptAccessCode(plain: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(secret), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${ct.toString("base64url")}`;
}

export function decryptAccessCode(blob: string, secret: string): string | null {
  if (typeof blob !== "string" || !blob.startsWith("v1.")) return null;
  const parts = blob.split(".");
  if (parts.length !== 4) return null;
  try {
    const iv = Buffer.from(parts[1]!, "base64url");
    const tag = Buffer.from(parts[2]!, "base64url");
    const ct = Buffer.from(parts[3]!, "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = createDecipheriv("aes-256-gcm", deriveKey(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Mask for admin list views: EH-••••-••••-ABCD */
export function maskAccessCode(normalized: string): string {
  const compact = normalized.replace(/-/g, "");
  const last = compact.slice(-4);
  return `EH-••••-••••-${last}`;
}
