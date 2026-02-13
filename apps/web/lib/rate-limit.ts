/**
 * In-memory rate limiter for server actions.
 *
 * Tracks attempts per key (IP, email, token) in a sliding window.
 * Good enough for a single-instance deployment. For multi-instance,
 * swap the Map for Redis.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

// Cleanup stale entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now > entry.resetAt) {
      store.delete(key);
    }
  }
}, 5 * 60 * 1000);

interface RateLimitOptions {
  /** Max attempts allowed in the window */
  max: number;
  /** Window duration in seconds */
  windowSec: number;
}

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

/**
 * Check and consume a rate limit attempt.
 *
 * @param key - Unique identifier (e.g. `signin:${email}`, `share-pw:${token}`)
 * @param opts - Rate limit configuration
 * @returns Whether the request is allowed
 *
 * @example
 * const { allowed } = checkRateLimit(`signin:${email}`, { max: 5, windowSec: 300 });
 * if (!allowed) return { success: false, error: 'Too many attempts. Try again later.' };
 */
export function checkRateLimit(key: string, opts: RateLimitOptions): RateLimitResult {
  const now = Date.now();
  const entry = store.get(key);

  // No existing entry or window expired — start fresh
  if (!entry || now > entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + opts.windowSec * 1000 });
    return { allowed: true, remaining: opts.max - 1, retryAfterSec: 0 };
  }

  // Within window
  if (entry.count < opts.max) {
    entry.count++;
    return { allowed: true, remaining: opts.max - entry.count, retryAfterSec: 0 };
  }

  // Exceeded
  const retryAfterSec = Math.ceil((entry.resetAt - now) / 1000);
  return { allowed: false, remaining: 0, retryAfterSec };
}
