/**
 * @workspace/supabase
 *
 * Centralized Supabase client factory and utilities for Halaty.
 *
 * Usage:
 * ```ts
 * // Browser client (Client Components)
 * import { createBrowserClient } from '@workspace/supabase/client';
 *
 * // Server client (Server Components, Route Handlers, Server Actions)
 * import { createServerClient, createAdminClient } from '@workspace/supabase/server';
 *
 * // Middleware helpers
 * import { updateSession, createAuthMiddleware } from '@workspace/supabase/middleware';
 *
 * // Database types
 * import type { Database } from '@workspace/supabase/types';
 *
 * // Storage utilities
 * import { STORAGE_BUCKETS, getDocumentPath } from '@workspace/supabase/storage';
 * ```
 */

// Re-export everything for convenience
export { createBrowserClient } from './client.js';
export { createServerClient, createAdminClient } from './server.js';
export { updateSession, createAuthMiddleware } from './middleware.js';
export type { Database } from './types/database.js';
export * from './storage/buckets.js';

// Re-export auth types from @supabase/supabase-js
export type { User as AuthUser } from '@supabase/supabase-js';
