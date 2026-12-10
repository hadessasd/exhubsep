/**
 * Buyer download grants for delivery blobs.
 * The asset id alone is not a credential. A grant is an HMAC that expires.
 * Admin downloads use the locked admin session and do not need a grant.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const DEFAULT_TTL_SEC = 12 * 60 * 60;

function signingSecret(): string {
  const candidates = [
    process.env.DELIVERY_SIGNING_SECRET,
    process.env.BETTER_AUTH_SECRET,
    process.env.SERIAL_ENCRYPTION_KEY,
  ];
  for (const raw of candidates) {
    const secret = raw?.trim() || "";
    if (secret.length < 16) continue;
    if (/change-me|examhub-dev/i.test(secret)) continue;
    return secret;
  }
  throw new Error(
    "Delivery downloads are locked until DELIVERY_SIGNING_SECRET or BETTER_AUTH_SECRET is set",
  );
}

export function signDeliveryGrant(
  assetId: string,
  ttlSec = DEFAULT_TTL_SEC,
): string {
  const id = assetId.trim();
  if (!id) throw new Error("asset id required");
  const ttl = Math.max(60, Math.min(24 * 60 * 60, Math.floor(ttlSec)));
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload = `${id}.${exp}`;
  const sig = createHmac("sha256", signingSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyDeliveryGrant(
  assetId: string,
  grant: string | null | undefined,
): boolean {
  const token = (grant || "").trim();
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [id, expStr, sig] = parts;
  if (!id || id !== assetId.trim()) return false;
  const exp = Number(expStr);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(exp) || exp < now || exp > now + 24 * 60 * 60 + 60) {
    return false;
  }
  let expected = "";
  try {
    expected = createHmac("sha256", signingSecret())
      .update(`${id}.${expStr}`)
      .digest("base64url");
  } catch {
    return false;
  }
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

/** Path a paid buyer can fetch. Fails closed if no signing secret is configured. */
export function buyerDeliveryPath(assetId: string, ttlSec?: number): string {
  const grant = signDeliveryGrant(assetId, ttlSec);
  return `/api/delivery/file/${encodeURIComponent(assetId)}?grant=${encodeURIComponent(grant)}`;
}

/** Never hand a raw Drive/http link to the page. Buyers get a short-lived grant instead. */
export function buyerFileUrl(asset: {
  id: string;
  hasFileBlob?: boolean;
  fileUrl?: string | null;
  externalUrl?: string | null;
}): string | null {
  const raw = (asset.fileUrl || asset.externalUrl || "").trim();
  if (
    asset.hasFileBlob ||
    raw.startsWith("disk:") ||
    /^https?:\/\//i.test(raw)
  ) {
    return buyerDeliveryPath(asset.id);
  }
  return raw || null;
}

/**
 * If `url` points at our delivery blob route, attach a fresh grant.
 * External links (Drive, Dropbox, etc.) are returned unchanged.
 */
export function sealBuyerFileUrl(
  url: string | null | undefined,
): string | null {
  if (!url?.trim()) return null;
  const trimmed = url.trim();
  let pathname = trimmed;
  let origin = "";
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const parsed = new URL(trimmed);
      origin = parsed.origin;
      pathname = parsed.pathname;
    }
  } catch {
    return null;
  }
  const match = pathname.match(/^\/api\/delivery\/file\/([^/]+)$/);
  if (!match?.[1]) return trimmed;
  let assetId = match[1];
  try {
    assetId = decodeURIComponent(assetId);
  } catch {
    return null;
  }
  const sealed = buyerDeliveryPath(assetId);
  return origin ? `${origin}${sealed}` : sealed;
}
