/**
 * Auth Zod Schemas
 *
 * Validation schemas for authentication operations.
 * Used by server actions in apps/web/lib/actions/auth.ts
 */

import { z } from 'zod';

// =============================================================================
// Sign Up Schema
// =============================================================================

export const signUpSchema = z
  .object({
    email: z.string().email('Valid email required'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type SignUpInput = z.infer<typeof signUpSchema>;

// =============================================================================
// Sign In Schema
// =============================================================================

export const signInSchema = z.object({
  email: z.string().email('Valid email required'),
  password: z.string().min(1, 'Password is required'),
});

export type SignInInput = z.infer<typeof signInSchema>;

// =============================================================================
// Reset Password Schema
// =============================================================================

export const resetPasswordSchema = z.object({
  email: z.string().email('Valid email required'),
});

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

// =============================================================================
// Update Password Schema (after reset)
// =============================================================================

export const updatePasswordSchema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type UpdatePasswordInput = z.infer<typeof updatePasswordSchema>;

// =============================================================================
// Verify OTP Schema
// =============================================================================

export const verifyOtpSchema = z.object({
  email: z.string().email('Valid email required'),
  token: z.string().length(6, 'OTP must be 6 digits'),
});

export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;

// =============================================================================
// Resend OTP Schema
// =============================================================================

export const resendOtpSchema = z.object({
  email: z.string().email('Valid email required'),
});

export type ResendOtpInput = z.infer<typeof resendOtpSchema>;

// =============================================================================
// Action Result Types
// =============================================================================

/**
 * Error type for server action responses.
 * Keys are field names (or '_form' for general errors).
 * Values are arrays of error messages.
 */
export type ActionError = {
  [key: string]: string[];
};

/**
 * Result type for server actions.
 * Either success with optional data, or failure with structured errors.
 */
export type ActionResult<T = void> =
  | { success: true; data?: T }
  | { success: false; error: ActionError };
