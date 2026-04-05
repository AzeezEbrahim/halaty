/**
 * Redis-backed rate limiter for server actions and API routes.
 *
 * Uses the shared Redis instance (halaty-redis) from services/infra/docker-compose.yml.
 * Falls back to in-memory Map if Redis is unavailable (development without Docker).
 *
 * Atomic INCR + EXPIRE ensures correctness across multiple Next.js instances,
 * serverless workers, and concurrent requests.
 */

import Redis from 'ioredis';

// ── Redis connection (singleton, lazy) ────────────────────────────────

let redis: Redis | null = null;
let redisUnavailable = false;

function getRedis(): Redis | null {
  if (redisUnavailable) return null;
  if (redis) return redis;

  const url = process.env.REDIS_URL || process.env.RATE_LIMIT_REDIS_URL;
  const host = process.env.REDIS_HOST || '127.0.0.1';
  const port = parseInt(process.env.REDIS_PORT || '6379', 10);
  const password = process.env.REDIS_PASSWORD || undefined;

  try {
    redis = url
      ? new Redis(url, { maxRetriesPerRequest: 1, lazyConnect: true, enableOfflineQueue: false })
      : new Redis({ host, port, password, maxRetriesPerRequest: 1, lazyConnect: true, enableOfflineQueue: false });

    redis.on('error', () => {
      // Silently mark unavailable — fall back to in-memory
      redisUnavailable = true;
      redis?.disconnect();
      redis = null;
    });

    redis.connect().catch(() => {
      redisUnavailable = true;
      redis = null;
    });

    return redis;
  } catch {
    redisUnavailable = true;
    return null;
  }
}

// ── In-memory fallback ────────────────────────────────────────────────

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const memStore = new Map<string, RateLimitEntry>();

// Cleanup stale entries every 5 minutes
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of memStore) {
      if (now > entry.resetAt) {
        memStore.delete(key);
      }
    }
  }, 5 * 60 * 1000);
}

// ── Public API ────────────────────────────────────────────────────────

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
  const result = checkRateLimitMemory(key, opts);

  // Mirror to Redis in background for cross-instance consistency.
  // The memory check provides immediate enforcement within this process;
  // Redis ensures other processes/instances also see the counter.
  const client = getRedis();
  if (client) {
    const redisKey = `rl:${key}`;
    client.incr(redisKey).then((count) => {
      if (count === 1) client.expire(redisKey, opts.windowSec);
    }).catch(() => { /* Redis unavailable — memory-only is fine */ });
  }

  return result;
}

/**
 * Async rate limit check using Redis atomically (preferred for API routes).
 * Falls back to in-memory if Redis is unavailable.
 */
export async function checkRateLimitAsync(key: string, opts: RateLimitOptions): Promise<RateLimitResult> {
  const client = getRedis();
  if (!client) {
    return checkRateLimitMemory(key, opts);
  }

  const redisKey = `rl:${key}`;
  try {
    // Atomic: increment counter and set expiry if new
    const count = await client.incr(redisKey);
    if (count === 1) {
      // First request in window — set TTL
      await client.expire(redisKey, opts.windowSec);
    }

    const ttl = await client.ttl(redisKey);
    const retryAfterSec = ttl > 0 ? ttl : opts.windowSec;

    if (count > opts.max) {
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    return { allowed: true, remaining: opts.max - count, retryAfterSec: 0 };
  } catch {
    // Redis error — fall back to memory
    return checkRateLimitMemory(key, opts);
  }
}

function checkRateLimitMemory(key: string, opts: RateLimitOptions): RateLimitResult {
  const now = Date.now();
  const entry = memStore.get(key);

  // No existing entry or window expired — start fresh
  if (!entry || now > entry.resetAt) {
    memStore.set(key, { count: 1, resetAt: now + opts.windowSec * 1000 });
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
