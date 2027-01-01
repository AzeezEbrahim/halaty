import { createBrowserClient as createSupabaseBrowserClient } from '@supabase/ssr';
import { DEMO_COOKIE } from './demo/cookie';
import type { Database } from './types/database.js';

/**
 * Create a Supabase client for browser/client-side usage.
 *
 * Usage:
 * ```ts
 * import { createBrowserClient } from '@workspace/supabase/client';
 * const supabase = createBrowserClient();
 * ```
 */
export function createBrowserClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      'Missing Supabase environment variables. ' +
        'Ensure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set.'
    );
  }

  // The public demo has no Supabase. The website answers these calls itself.
  if (process.env.NEXT_PUBLIC_DEMO_MODE === 'true' && typeof window !== 'undefined') {
    return createSupabaseBrowserClient<Database>(`${window.location.origin}/demo-api`, supabaseAnonKey, {
      cookieOptions: DEMO_COOKIE,
    });
  }

  return createSupabaseBrowserClient<Database>(supabaseUrl, supabaseAnonKey);
}

export type { Database };
