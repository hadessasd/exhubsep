/** Small in-memory fixed-window rate limiter (per process). Pure; unit-tested. */
export type RateLimiter = {
  check(key: string, now?: number): { ok: boolean; retryAfterSec: number };
};

export function createRateLimiter(opts: { windowMs: number; max: number }): RateLimiter {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return {
    check(key, now = Date.now()) {
      if (hits.size > 10_000) {
        for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      }
      const cur = hits.get(key);
      if (!cur || cur.resetAt <= now) {
        hits.set(key, { count: 1, resetAt: now + opts.windowMs });
        return { ok: true, retryAfterSec: 0 };
      }
      cur.count += 1;
      if (cur.count > opts.max) {
        return { ok: false, retryAfterSec: Math.ceil((cur.resetAt - now) / 1000) };
      }
      return { ok: true, retryAfterSec: 0 };
    },
  };
}
