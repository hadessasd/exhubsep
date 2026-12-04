/**
 * Short-lived HMAC tokens for delivery-file downloads. Pure; unit-tested.
 * A token is bound to a file id + user id and expires. The download route
 * still also checks that the session user has a paid order for that package.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const FILE_ID = /^df_[a-f0-9]{24}$/;
const USER_ID = /^[A-Za-z0-9_-]{1,120}$/;

export const FILE_TOKEN_TTL_SECONDS = 2 * 60 * 60;

export function isDeliveryFileId(v: unknown): v is string {
  return typeof v === "string" && FILE_ID.test(v);
}

export function signFileToken(
  input: { fileId: string; userId: string; now?: number; ttlSeconds?: number },
  secret: string,
): string {
  if (!isDeliveryFileId(input.fileId) || !USER_ID.test(input.userId) || !secret) {
    throw new Error("invalid file token input");
  }
  const exp = Math.floor((input.now ?? Date.now()) / 1000) + (input.ttlSeconds ?? FILE_TOKEN_TTL_SECONDS);
  const payload = `${input.fileId}.${input.userId}.${exp}`;
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyFileToken(
  token: string | null | undefined,
  secret: string,
  now = Date.now(),
): { fileId: string; userId: string; exp: number } | null {
  if (!token || typeof token !== "string" || token.length > 240 || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [fileId, userId, expStr, sig] = parts;
  if (!isDeliveryFileId(fileId) || !USER_ID.test(userId!) || !/^\d{10,12}$/.test(expStr ?? "")) return null;
  const exp = Number(expStr);
  if (exp < Math.floor(now / 1000)) return null;
  const payload = `${fileId}.${userId}.${exp}`;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig ?? "", "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return null;
  if (!timingSafeEqual(a, b)) return null;
  return { fileId: fileId!, userId: userId!, exp };
}
