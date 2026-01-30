/**
 * Auth Server Actions Contract
 *
 * File: apps/web/lib/actions/auth.ts
 *
 * These are the signatures for authentication server actions.
 * All actions use Zod validation and return structured error responses.
 */

import { z } from 'zod'

// ============================================================================
// Schemas (to be created in packages/types/src/schemas/auth.schema.ts)
// ============================================================================

export const signUpSchema = z.object({
  email: z.string().email('Valid email required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
})

export const signInSchema = z.object({
  email: z.string().email('Valid email required'),
  password: z.string().min(1, 'Password is required'),
})

export const resetPasswordSchema = z.object({
  email: z.string().email('Valid email required'),
})

export const updatePasswordSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
})

// ============================================================================
// Types
// ============================================================================

export type SignUpInput = z.infer<typeof signUpSchema>
export type SignInInput = z.infer<typeof signInSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>
export type UpdatePasswordInput = z.infer<typeof updatePasswordSchema>

export type ActionError = {
  [key: string]: string[]
}

export type ActionResult<T = void> =
  | { success: true; data?: T }
  | { success: false; error: ActionError }

// ============================================================================
// Server Action Signatures
// ============================================================================

/**
 * Sign up a new user with email and password.
 *
 * Flow:
 * 1. Validate input with signUpSchema
 * 2. Call Supabase auth.signUp()
 * 3. On success, redirect to /login?message=check-email
 * 4. On error, return field-level errors
 *
 * Note: Supabase auth trigger creates user/profile/subscription automatically.
 */
export async function signUp(formData: FormData): Promise<ActionResult | never> {
  // Implementation in apps/web/lib/actions/auth.ts
  throw new Error('Contract only - implement in auth.ts')
}

/**
 * Sign in an existing user with email and password.
 *
 * Flow:
 * 1. Validate input with signInSchema
 * 2. Call Supabase auth.signInWithPassword()
 * 3. On success, redirect to /dashboard
 * 4. On error, return { _form: [error.message] }
 */
export async function signIn(formData: FormData): Promise<ActionResult | never> {
  // Implementation in apps/web/lib/actions/auth.ts
  throw new Error('Contract only - implement in auth.ts')
}

/**
 * Sign out the current user.
 *
 * Flow:
 * 1. Call Supabase auth.signOut()
 * 2. Redirect to /login
 */
export async function signOut(): Promise<never> {
  // Implementation in apps/web/lib/actions/auth.ts
  throw new Error('Contract only - implement in auth.ts')
}

/**
 * Request a password reset email.
 *
 * Flow:
 * 1. Validate input with resetPasswordSchema
 * 2. Call Supabase auth.resetPasswordForEmail()
 * 3. Always return success (don't reveal if email exists)
 */
export async function resetPassword(formData: FormData): Promise<ActionResult> {
  // Implementation in apps/web/lib/actions/auth.ts
  throw new Error('Contract only - implement in auth.ts')
}

/**
 * Update password (after clicking reset link).
 *
 * Flow:
 * 1. Validate input with updatePasswordSchema
 * 2. Call Supabase auth.updateUser({ password })
 * 3. On success, redirect to /login?message=password-updated
 * 4. On error, return field-level errors
 */
export async function updatePassword(formData: FormData): Promise<ActionResult | never> {
  // Implementation in apps/web/lib/actions/auth.ts
  throw new Error('Contract only - implement in auth.ts')
}

// ============================================================================
// Auth Callback Route Contract
// ============================================================================

/**
 * GET /auth/callback
 *
 * Handles email confirmation and OAuth callbacks from Supabase.
 *
 * Query params:
 * - code: Auth code to exchange for session
 * - next: Redirect destination after auth (default: /dashboard)
 *
 * Flow:
 * 1. Extract code and next from URL
 * 2. Call Supabase auth.exchangeCodeForSession(code)
 * 3. On success, redirect to next
 * 4. On error, redirect to /login?error=auth_callback_error
 */
// Route handler in apps/web/app/auth/callback/route.ts
