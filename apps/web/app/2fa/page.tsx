import { redirect } from 'next/navigation';
import { createServerClient } from '@workspace/supabase/server';
import { TwoFactorPageClient } from './page-client';

/**
 * 2FA Verification Page (Server Component)
 *
 * Shows 6-digit code input after sign-in when user has email 2FA enabled.
 *
 * The decision to show this page is based on the SERVER-SIDE
 * `two_factor_pending` flag (source of truth), NOT the removable
 * halaty-2fa-pending cookie. This keeps it consistent with the dashboard
 * layout's enforcement and prevents a redirect loop if the cookie is
 * tampered with.
 */
export default async function TwoFactorPage() {
  // Get current user's email from session
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !user.email) {
    redirect('/signup');
  }

  // Check the server-side pending flag. If the user is not actually pending
  // 2FA (already verified, or 2FA not enabled), send them to the dashboard.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userRow } = await (supabase as any)
    .from('users')
    .select('email_2fa_enabled, two_factor_pending')
    .eq('external_auth_id', user.id)
    .single();

  if (!userRow?.email_2fa_enabled || !userRow.two_factor_pending) {
    redirect('/dashboard');
  }

  // Mask email for display (e.g., a***@gmail.com)
  const [localPart = '', domain = ''] = user.email.split('@');
  const maskedEmail = localPart.length > 2
    ? `${localPart[0]}${'*'.repeat(Math.min(localPart.length - 1, 5))}@${domain}`
    : `${localPart}@${domain}`;

  return <TwoFactorPageClient maskedEmail={maskedEmail} />;
}
