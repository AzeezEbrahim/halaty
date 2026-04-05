/**
 * Auth Zod Schemas
 *
 * Validation schemas for authentication operations.
 * Used by server actions in apps/web/lib/actions/auth.ts
 */

import { z } from 'zod';
// 3,000+ disposable/temporary email domains (auto-updated via npm)
import disposableDomains from 'disposable-email-domains';

// =============================================================================
// Sign Up Schema
// =============================================================================

// Password validation regex: at least one letter, one number, and one special character
const passwordRegex = /^(?=.*[a-zA-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])/;

// Set for O(1) lookup instead of Array.includes O(n)
const disposableDomainSet = new Set(disposableDomains);

// Additional domains not in the package (RFC 2606 reserved + common test domains)
const EXTRA_BLOCKED_DOMAINS = ['example.com', 'example.org', 'example.net', 'test.com', 'localhost', 'invalid'];
for (const d of EXTRA_BLOCKED_DOMAINS) disposableDomainSet.add(d);

/** Validates email domain is not disposable/temporary/reserved */
function isRealEmail(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase();
  if (!domain) return false;
  if (disposableDomainSet.has(domain)) return false;
  // Must have a real TLD (at least 2 chars, has a dot)
  const tld = domain.split('.').pop();
  if (!tld || tld.length < 2) return false;
  if (!domain.includes('.')) return false;
  return true;
}

export const signUpSchema = z
  .object({
    email: z.string().email('Valid email required')
      .refine(isRealEmail, 'Please use a real email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(passwordRegex, 'Password must contain a letter, a number, and a special character'),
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
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(passwordRegex, 'Password must contain a letter, a number, and a special character'),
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
// Change Password Schema (from settings, requires current password)
// =============================================================================

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .regex(passwordRegex, 'Password must contain a letter, a number, and a special character'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// =============================================================================
// Phone Number Schema
// =============================================================================

// Comprehensive country codes list sorted by region (Middle East first, then alphabetically)
export const countryCodes = [
  // Middle East & Gulf (prioritized)
  { code: '+966', country: 'Saudi Arabia', flag: '🇸🇦' },
  { code: '+971', country: 'UAE', flag: '🇦🇪' },
  { code: '+974', country: 'Qatar', flag: '🇶🇦' },
  { code: '+973', country: 'Bahrain', flag: '🇧🇭' },
  { code: '+965', country: 'Kuwait', flag: '🇰🇼' },
  { code: '+968', country: 'Oman', flag: '🇴🇲' },
  { code: '+962', country: 'Jordan', flag: '🇯🇴' },
  { code: '+20', country: 'Egypt', flag: '🇪🇬' },
  { code: '+961', country: 'Lebanon', flag: '🇱🇧' },
  { code: '+963', country: 'Syria', flag: '🇸🇾' },
  { code: '+964', country: 'Iraq', flag: '🇮🇶' },
  { code: '+967', country: 'Yemen', flag: '🇾🇪' },
  { code: '+970', country: 'Palestine', flag: '🇵🇸' },
  { code: '+972', country: 'Israel', flag: '🇮🇱' },
  // North Africa
  { code: '+212', country: 'Morocco', flag: '🇲🇦' },
  { code: '+213', country: 'Algeria', flag: '🇩🇿' },
  { code: '+216', country: 'Tunisia', flag: '🇹🇳' },
  { code: '+218', country: 'Libya', flag: '🇱🇾' },
  { code: '+249', country: 'Sudan', flag: '🇸🇩' },
  // Major countries
  { code: '+1', country: 'USA/Canada', flag: '🇺🇸' },
  { code: '+44', country: 'United Kingdom', flag: '🇬🇧' },
  { code: '+33', country: 'France', flag: '🇫🇷' },
  { code: '+49', country: 'Germany', flag: '🇩🇪' },
  { code: '+39', country: 'Italy', flag: '🇮🇹' },
  { code: '+34', country: 'Spain', flag: '🇪🇸' },
  { code: '+31', country: 'Netherlands', flag: '🇳🇱' },
  { code: '+32', country: 'Belgium', flag: '🇧🇪' },
  { code: '+41', country: 'Switzerland', flag: '🇨🇭' },
  { code: '+43', country: 'Austria', flag: '🇦🇹' },
  { code: '+46', country: 'Sweden', flag: '🇸🇪' },
  { code: '+47', country: 'Norway', flag: '🇳🇴' },
  { code: '+45', country: 'Denmark', flag: '🇩🇰' },
  { code: '+358', country: 'Finland', flag: '🇫🇮' },
  { code: '+353', country: 'Ireland', flag: '🇮🇪' },
  { code: '+351', country: 'Portugal', flag: '🇵🇹' },
  { code: '+30', country: 'Greece', flag: '🇬🇷' },
  { code: '+48', country: 'Poland', flag: '🇵🇱' },
  { code: '+7', country: 'Russia', flag: '🇷🇺' },
  { code: '+380', country: 'Ukraine', flag: '🇺🇦' },
  { code: '+90', country: 'Turkey', flag: '🇹🇷' },
  // Asia
  { code: '+86', country: 'China', flag: '🇨🇳' },
  { code: '+81', country: 'Japan', flag: '🇯🇵' },
  { code: '+82', country: 'South Korea', flag: '🇰🇷' },
  { code: '+91', country: 'India', flag: '🇮🇳' },
  { code: '+92', country: 'Pakistan', flag: '🇵🇰' },
  { code: '+880', country: 'Bangladesh', flag: '🇧🇩' },
  { code: '+62', country: 'Indonesia', flag: '🇮🇩' },
  { code: '+60', country: 'Malaysia', flag: '🇲🇾' },
  { code: '+65', country: 'Singapore', flag: '🇸🇬' },
  { code: '+66', country: 'Thailand', flag: '🇹🇭' },
  { code: '+84', country: 'Vietnam', flag: '🇻🇳' },
  { code: '+63', country: 'Philippines', flag: '🇵🇭' },
  { code: '+852', country: 'Hong Kong', flag: '🇭🇰' },
  { code: '+886', country: 'Taiwan', flag: '🇹🇼' },
  // Oceania
  { code: '+61', country: 'Australia', flag: '🇦🇺' },
  { code: '+64', country: 'New Zealand', flag: '🇳🇿' },
  // Americas
  { code: '+52', country: 'Mexico', flag: '🇲🇽' },
  { code: '+55', country: 'Brazil', flag: '🇧🇷' },
  { code: '+54', country: 'Argentina', flag: '🇦🇷' },
  { code: '+57', country: 'Colombia', flag: '🇨🇴' },
  { code: '+56', country: 'Chile', flag: '🇨🇱' },
  { code: '+51', country: 'Peru', flag: '🇵🇪' },
  // Africa
  { code: '+27', country: 'South Africa', flag: '🇿🇦' },
  { code: '+234', country: 'Nigeria', flag: '🇳🇬' },
  { code: '+254', country: 'Kenya', flag: '🇰🇪' },
  { code: '+233', country: 'Ghana', flag: '🇬🇭' },
] as const;

export const updatePhoneSchema = z.object({
  countryCode: z.string().min(1, 'Country code is required'),
  phoneNumber: z.string()
    .min(7, 'Phone number must be at least 7 digits')
    .max(15, 'Phone number is too long')
    .regex(/^[0-9]+$/, 'Phone number must contain only digits'),
});

export type UpdatePhoneInput = z.infer<typeof updatePhoneSchema>;

// =============================================================================
// Update Email Schema
// =============================================================================

export const updateEmailSchema = z.object({
  newEmail: z.string().email('Valid email required'),
  password: z.string().min(1, 'Password is required to change email'),
});

export type UpdateEmailInput = z.infer<typeof updateEmailSchema>;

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
