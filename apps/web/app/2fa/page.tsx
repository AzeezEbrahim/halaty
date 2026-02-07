import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createServerClient } from '@workspace/supabase/server';
import { TWO_FACTOR_PENDING_COOKIE } from '@/lib/constants/auth';
import { TwoFactorPageClient } from './page-client';

/**
 * 2FA Verification Page (Server Component)
 *
 * Shows 6-digit code input after sign-in when user has email 2FA enabled.
 * Requires the 2FA pending cookie to be present (set during sign-in).
 */
export default async function TwoFactorPage() {
  const cookieStore = await cookies();
  const pending = cookieStore.get(TWO_FACTOR_PENDING_COOKIE)?.value;

  // If no pending 2FA cookie, redirect to dashboard (already verified or not needed)
  if (!pending) {
    redirect('/dashboard');
  }

  // Get current user's email from session
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user || !user.email) {
    redirect('/signup');
  }

  // Mask email for display (e.g., a***@gmail.com)
  const [localPart = '', domain = ''] = user.email.split('@');
  const maskedEmail = localPart.length > 2
    ? `${localPart[0]}${'*'.repeat(Math.min(localPart.length - 1, 5))}@${domain}`
    : `${localPart}@${domain}`;

  return <TwoFactorPageClient maskedEmail={maskedEmail} />;
}
