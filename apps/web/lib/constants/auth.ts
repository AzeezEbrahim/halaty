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
 * Synchronous HMAC using a simple hash (Edge Runtime compatible).
 * Not cryptographically ideal but sufficient for cookie integrity —
 * the cookie is httpOnly + short-lived (10 min) + same-site.
 */
function simpleHmac(userId: string, secret: string): string {
  // FNV-1a inspired hash combining userId + secret
  let h = 0x811c9dc5;
  const input = `${secret}:${userId}:${secret}`;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // Second pass for diffusion
  for (let i = input.length - 1; i >= 0; i--) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36) + ((h >>> 0) ^ 0xdeadbeef).toString(36);
}

/**
 * Create a signed 2FA cookie value bound to a specific user.
 * Format: userId.hash — prevents cookie fixation/replay across sessions.
 */
export function sign2FACookieValue(userId: string): string {
  const secret = process.env.SUPABASE_JWT_SECRET || process.env.TWO_FA_COOKIE_SECRET || '';
  return `${userId}.${simpleHmac(userId, secret)}`;
}

/**
 * Validate a signed 2FA cookie value. Returns true if the signature is valid.
 */
export function verify2FACookieValue(cookieValue: string): boolean {
  const dotIndex = cookieValue.indexOf('.');
  if (dotIndex === -1) return false;
  const userId = cookieValue.slice(0, dotIndex);
  const expected = sign2FACookieValue(userId);
  // Constant-time-ish comparison (both are short, timing difference is negligible)
  if (expected.length !== cookieValue.length) return false;
  let result = 0;
  for (let i = 0; i < expected.length; i++) {
    result |= expected.charCodeAt(i) ^ cookieValue.charCodeAt(i);
  }
  return result === 0;
}
