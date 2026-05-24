/**
 * Two-Factor Authentication Helpers (internal — NOT server actions).
 *
 * These functions accept userId directly and use the admin client.
 * They must only be called from authenticated server-side code.
 */

import { createHmac } from 'crypto';
import { createAdminClient } from '@workspace/supabase/server';
import { sendEmail } from '@/lib/email/send';
import { render2FAEmail } from '@/lib/email/templates/two-factor';

/**
 * Generate a random 6-digit code.
 */
function generateCode(): string {
  const array = new Uint32Array(1);
  crypto.getRandomValues(array);
  return String(array[0]! % 1000000).padStart(6, '0');
}

/**
 * HMAC-SHA-256 of a 2FA code, keyed by a server secret, for storage AT REST.
 * We never persist the plaintext code — only this digest — so a DB leak,
 * backup, or future RLS slip can't expose live login codes. Deterministic, so
 * verification simply re-hashes the user's input and compares digests. The
 * per-user row scoping (user_id) makes cross-user hash collisions irrelevant.
 */
function hashCode(code: string): string {
  const secret = process.env.TWO_FA_COOKIE_SECRET || process.env.SUPABASE_JWT_SECRET || '';
  return createHmac('sha256', secret).update(code).digest('hex');
}

/**
 * Generate a 2FA code, store it in DB, and send via email.
 */
export async function generate2FACode(
  userId: string,
  email: string
): Promise<{ success: boolean; error?: string }> {
  const admin = await createAdminClient();

  // Invalidate any existing unused codes for this user
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (admin as any)
    .from('email_2fa_codes')
    .update({ used: true })
    .eq('user_id', userId)
    .eq('used', false);

  const code = generateCode();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: insertError } = await (admin as any)
    .from('email_2fa_codes')
    .insert({
      user_id: userId,
      code: hashCode(code), // store HMAC digest, never the plaintext code
      expires_at: expiresAt.toISOString(),
    });

  if (insertError) {
    console.error('[generate2FACode] Insert error:', insertError);
    return { success: false, error: 'Failed to generate code' };
  }

  // Send email
  const result = await sendEmail({
    to: email,
    subject: 'Your Halaty Verification Code',
    html: render2FAEmail(code),
  });

  if (!result.success) {
    return { success: false, error: result.error || 'Failed to send verification email' };
  }

  return { success: true };
}

/**
 * Verify a 2FA code against the database.
 */
export async function verify2FACode(
  userId: string,
  code: string
): Promise<{ success: boolean; error?: string }> {
  const admin = await createAdminClient();

  // Find a matching, unused, non-expired code
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (admin as any)
    .from('email_2fa_codes')
    .select('id, expires_at')
    .eq('user_id', userId)
    .eq('code', hashCode(code))
    .eq('used', false)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) {
    return { success: false, error: 'invalidCode' };
  }

  // Check expiration
  if (new Date(data.expires_at) < new Date()) {
    return { success: false, error: 'codeExpired' };
  }

  // Mark as used
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (admin as any)
    .from('email_2fa_codes')
    .update({ used: true })
    .eq('id', data.id);

  return { success: true };
}
