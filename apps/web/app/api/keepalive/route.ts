/**
 * Supabase keep-alive endpoint.
 *
 * Supabase FREE-tier projects auto-pause after ~7 days with no API requests.
 * A Vercel Cron (see apps/web/vercel.json) hits this daily so the project never
 * goes idle. Only DATABASE activity counts, and Supabase suggests a few queries a
 * day. Pinging the REST root doesn't reach the database: that is how the project
 * got paused in August 2026 with this cron running. Harmless to call manually.
 *
 * No-op cost-wise, and safe to leave in place even on a paid plan.
 */
import { NextResponse } from 'next/server';
import { isDemoMode } from '@/lib/constants/demo';

export const dynamic = 'force-dynamic';

/** Queries per call. Supabase asks for "a few" a day. */
const QUERIES = 3;

/**
 * Cap for each query. Override with `KEEPALIVE_PING_TIMEOUT_MS`.
 * Bounded so a hanging Supabase host cannot stall the cron invocation.
 */
const PING_TIMEOUT_MS = (() => {
  const parsed = Number.parseInt(process.env.KEEPALIVE_PING_TIMEOUT_MS ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5000;
})();

export async function GET() {
  if (isDemoMode()) return NextResponse.json({ ok: true, demo: true });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ ok: false, reason: 'supabase env missing' }, { status: 500 });
  }

  let supabaseStatus = 0;
  let reason: string | undefined;
  try {
    for (let i = 0; i < QUERIES; i++) {
      const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/users?select=id&limit=1`, {
        method: 'HEAD',
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(PING_TIMEOUT_MS),
      });
      supabaseStatus = res.status;
    }
  } catch (error) {
    reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  }

  // Only a 2xx proves the query reached the database. A 0 (fetch threw, e.g. ENOTFOUND because a
  // paused free-tier project's DNS record was withdrawn) or a 5xx means it is
  // not, and we must say so with a NON-2xx status.
  //
  // This used to return `{ ok: true }` with HTTP 200 unconditionally, swallowing
  // the error. It reported healthy every day for a week while Supabase was down
  // and the site was intermittently 504ing — a health check that cannot fail is
  // not a health check. Anything watching this endpoint now actually sees it.
  const reachable = supabaseStatus >= 200 && supabaseStatus < 300;

  return NextResponse.json(
    { ok: reachable, supabase: supabaseStatus, at: new Date().toISOString(), ...(reason ? { reason } : {}) },
    { status: reachable ? 200 : 503 },
  );
}
