/**
 * Auth Constants
 *
 * Shared constants for authentication functionality.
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
