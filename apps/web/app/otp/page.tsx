import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getSafeAuthUser } from '@/lib/queries/user';
import { PENDING_VERIFICATION_COOKIE } from '@/lib/constants/auth';
import { OTPPageClient } from './page-client';

/**
 * OTP Verification Page (Server Component)
 *
 * This page handles email verification via OTP code.
 * It reads the email from:
 * 1. URL query parameter (?email=xxx) - primary
 * 2. HTTP-only cookie - fallback for page refresh
 *
 * If no email is available, redirects to signup with error.
 * If user is already authenticated, redirects to dashboard.
 */
export default async function OTPPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string }>;
}) {
  // Check if user is already authenticated
  const user = await getSafeAuthUser();
  if (user) {
    redirect('/dashboard');
  }

  const params = await searchParams;

  // Get email from URL param first, then from cookie
  let email = params.email;

  if (!email) {
    const cookieStore = await cookies();
    email = cookieStore.get(PENDING_VERIFICATION_COOKIE)?.value;
  }

  // If no email available, redirect to signup
  if (!email) {
    redirect('/signup?error=missing_email');
  }

  return <OTPPageClient email={email} error={params.error} />;
}
