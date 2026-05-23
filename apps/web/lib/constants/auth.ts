/**
 * Auth Constants
 *
 * Shared constants for authentication functionality.
 * NOTE: This file is imported by middleware.ts which runs in Edge Runtime.
 * Only use Web Crypto API — no Node.js 'crypto' module.
 */

/**
 * Cookie name for storing pending verification email.
 * This allows the OTP page to persist across browser refresh/close (within 1 hour).
 */
export const PENDING_VERIFICATION_COOKIE = 'halaty-pending-verification';

/**
 * Cookie name for tracking pending 2FA verification.
 * Set after successful password/OAuth sign-in when user has 2FA enabled.
 * Cleared after successful 2FA code verification.
 */
export const TWO_FACTOR_PENDING_COOKIE = 'halaty-2fa-pending';

/**
 * HMAC-SHA-256 over the userId, keyed by a server secret, using the Web
 * Crypto API (available in both the Edge Runtime and Node). Returns a
 * lowercase hex digest.
 *
 * NOTE: this cookie is only a UX redirect hint. The authoritative 2FA gate
 * is the server-side `two_factor_pending` flag on the users table. The HMAC
 * here exists to prevent a client from forging a *pending* state for an
 * arbitrary userId; it is no longer the security boundary, but it should
 * still be a real MAC.
 */
async function hmacSha256(userId: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(userId));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getCookieSecret(): string {
  return process.env.TWO_FA_COOKIE_SECRET || process.env.SUPABASE_JWT_SECRET || '';
}

/**
 * Create a signed 2FA cookie value bound to a specific user.
 * Format: userId.hexHmac — prevents cookie fixation/replay across users.
 */
export async function sign2FACookieValue(userId: string): Promise<string> {
  return `${userId}.${await hmacSha256(userId, getCookieSecret())}`;
}

/**
 * Validate a signed 2FA cookie value. Returns true if the signature is valid.
 * Uses a constant-time comparison.
 */
export async function verify2FACookieValue(cookieValue: string): Promise<boolean> {
  const dotIndex = cookieValue.indexOf('.');
  if (dotIndex === -1) return false;
  const userId = cookieValue.slice(0, dotIndex);
  const expected = await sign2FACookieValue(userId);
  if (expected.length !== cookieValue.length) return false;
  let result = 0;
  for (let i = 0; i < expected.length; i++) {
    result |= expected.charCodeAt(i) ^ cookieValue.charCodeAt(i);
  }
  return result === 0;
}
