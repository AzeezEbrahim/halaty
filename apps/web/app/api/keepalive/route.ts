/**
 * Supabase keep-alive endpoint.
 *
 * Supabase FREE-tier projects auto-pause after ~7 days with no API requests.
 * A Vercel Cron (see apps/web/vercel.json) hits this daily so the project never
 * goes idle. Two things count as Supabase activity per call: (1) the auth
 * middleware runs `supabase.auth.getUser()` on this request, and (2) we ping the
 * REST root below explicitly. Harmless to call manually.
 *
 * No-op cost-wise, and safe to leave in place even on a paid plan.
 */
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return NextResponse.json({ ok: false, reason: 'supabase env missing' }, { status: 500 });
  }

  let supabaseStatus = 0;
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/`, {
      headers: { apikey: key },
      cache: 'no-store',
    });
    supabaseStatus = res.status;
  } catch {
    // The middleware getUser() call already counted as activity; ignore transient errors.
  }

  return NextResponse.json({ ok: true, supabase: supabaseStatus, at: new Date().toISOString() });
}
