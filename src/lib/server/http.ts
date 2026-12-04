/** Small HTTP helpers for server routes — SERVER-ONLY. */
import { createRateLimiter, type RateLimiter } from "@/lib/core/rate-limit";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200, extra?: HeadersInit): Response {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  if (extra) new Headers(extra).forEach((v, k) => headers.set(k, v));
  return new Response(JSON.stringify(data), { status, headers });
}

/** Never leak internals: only HttpError messages reach the client. */
export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) {
    const extra: HeadersInit | undefined =
      err.status === 429 ? { "retry-after": "60" } : undefined;
    return json({ error: err.message }, err.status, extra);
  }
  console.error("[examhub]", err);
  return json({ error: "Something went wrong" }, 500);
}

/** Client IP (Render / proxies set x-forwarded-for; first hop is the client). */
export function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

/**
 * Reject cross-site scripted requests for cookie-authenticated mutations
 * (defense in depth on top of SameSite=Lax cookies).
 */
export function assertSameOrigin(request: Request): void {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    throw new HttpError(403, "Cross-site request blocked");
  }
  const origin = request.headers.get("origin");
  if (origin) {
    const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
    try {
      if (host && new URL(origin).host !== host) {
        throw new HttpError(403, "Cross-site request blocked");
      }
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(403, "Bad origin");
    }
  }
}

const limiters = new Map<string, RateLimiter>();

/** Named fixed-window limiter; throws 429 when exceeded. */
export function rateLimit(name: string, key: string, max: number, windowMs = 60_000): void {
  let rl = limiters.get(name);
  if (!rl) {
    rl = createRateLimiter({ windowMs, max });
    limiters.set(name, rl);
  }
  if (!rl.check(key).ok) throw new HttpError(429, "Too many requests — try again shortly");
}

/** Read a raw request body with a hard size cap (rejects early on Content-Length). */
export async function readBodyLimited(request: Request, maxBytes: number): Promise<Buffer> {
  const declared = Number(request.headers.get("content-length") || "0");
  if (declared > maxBytes) throw new HttpError(413, "File too large");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Empty body");
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, "File too large");
    }
    chunks.push(value);
  }
  if (total === 0) throw new HttpError(400, "Empty body");
  return Buffer.concat(chunks);
}

export function toBuffer(v: unknown): Buffer {
  if (Buffer.isBuffer(v)) return v;
  if (v instanceof Uint8Array) return Buffer.from(v.buffer, v.byteOffset, v.byteLength);
  if (typeof v === "string") {
    // pg may return bytea as "\x…" hex text in some configs
    if (v.startsWith("\\x")) return Buffer.from(v.slice(2), "hex");
    return Buffer.from(v, "binary");
  }
  return Buffer.alloc(0);
}
