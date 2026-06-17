// Minimal in-memory rate limiter.
//
// NOTE: Vercel serverless instances are ephemeral and not shared, so this only
// throttles bursts hitting a single warm instance. For real protection across
// instances use a shared store (e.g. Upstash Redis / @vercel/kv). It is included
// here as a cheap first line of defence against trivial abuse/cost-runaway.

type Bucket = { count: number; resetAt: number };

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { ok: true, retryAfter: 0 };
  }

  if (bucket.count >= MAX_REQUESTS) {
    return { ok: false, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) };
  }

  bucket.count += 1;
  return { ok: true, retryAfter: 0 };
}

export function clientKey(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  const ip = fwd ? fwd.split(',')[0].trim() : 'unknown';
  return ip || 'unknown';
}
