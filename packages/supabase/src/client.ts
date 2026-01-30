import { createBrowserClient as createSupabaseBrowserClient } from '@supabase/ssr';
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

  return createSupabaseBrowserClient<Database>(supabaseUrl, supabaseAnonKey);
}

export type { Database };
