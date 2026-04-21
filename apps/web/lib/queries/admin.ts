import { createServerClient } from '@workspace/supabase/server';

/**
 * Check if the current authenticated user is an admin.
 * Uses ADMIN_EMAILS env var (comma-separated email allowlist).
 */
export async function isAdmin(): Promise<boolean> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return false;

  const allowlist = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return allowlist.includes(user.email.toLowerCase());
}

/**
 * Admin guard for API routes. Returns 403 if not admin.
 * Usage: const guard = await requireAdmin(); if (guard) return guard;
 */
export async function requireAdmin(): Promise<Response | null> {
  const admin = await isAdmin();
  if (!admin) {
    return Response.json({ error: 'Admin access required' }, { status: 403 });
  }
  return null;
}
