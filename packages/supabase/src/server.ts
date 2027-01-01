import { createServerClient as createSupabaseServerClient } from '@supabase/ssr';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { DEMO_COOKIE } from './demo/cookie';
import type { Database } from './types/database.js';

// Type for cookie store methods - compatible with Next.js cookies()
interface CookieOptions {
  domain?: string;
  expires?: Date;
  httpOnly?: boolean;
  maxAge?: number;
  path?: string;
  priority?: 'low' | 'medium' | 'high';
  sameSite?: boolean | 'lax' | 'strict' | 'none';
  secure?: boolean;
}

interface Cookie {
  name: string;
  value: string;
}

interface CookieToSet extends Cookie {
  options?: CookieOptions;
}

/**
 * For the public demo, which has no Supabase: answer from the built-in data.
 * The import is removed from normal builds, because the flag is fixed at build time.
 */
export async function demoOptions() {
  if (process.env.NEXT_PUBLIC_DEMO_MODE !== 'true') return {};
  const { demoFetch } = await import('./demo/backend');
  return { global: { fetch: demoFetch }, cookieOptions: DEMO_COOKIE };
}

/**
 * Create a Supabase client for server-side usage (Server Components, Route Handlers, Server Actions).
 *
 * Usage:
 * ```ts
 * import { createServerClient } from '@workspace/supabase/server';
 * const supabase = await createServerClient();
 * ```
 */
export async function createServerClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      'Missing Supabase environment variables. ' +
        'Ensure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are set.'
    );
  }

  // Dynamic import to avoid bundling issues
  const { cookies } = await import('next/headers');
  const cookieStore = await cookies();

  return createSupabaseServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    ...(await demoOptions()),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch (error) {
          // Expected in Server Components (read-only cookie store).
          // Should NOT happen in Server Actions or Route Handlers.
          console.warn('[supabase/server] setAll failed (expected in Server Components):', error);
        }
      },
    },
  });
}

/**
 * Create a Supabase admin client with service role key.
 * Use only in secure server contexts (API routes, server actions).
 *
 * WARNING: This bypasses RLS policies. Use with caution.
 */
export async function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey =
    process.env.NEXT_PUBLIC_DEMO_MODE === 'true' ? 'demo' : process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error(
      'Missing Supabase environment variables. ' +
        'Ensure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set.'
    );
  }

  // Use standard client (not SSR) for admin operations to properly bypass RLS
  return createSupabaseClient<Database>(supabaseUrl, supabaseServiceKey, {
    global: (await demoOptions()).global,
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export type { Database };
