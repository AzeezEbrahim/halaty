import { z } from 'zod';

// =============================================================================
// Enum Schemas
// =============================================================================

export const userStatusSchema = z.enum(['active', 'suspended', 'deleted']);
export const appLanguageSchema = z.enum(['en', 'ar']);
export const appThemeSchema = z.enum(['light', 'dark', 'system']);

// =============================================================================
// User Schemas
// =============================================================================

/** Schema for creating a new user (server-side, after auth) */
export const userInsertSchema = z.object({
  externalAuthId: z.string().uuid(),
  email: z.string().email('Invalid email address'),
  phone: z
    .string()
    .regex(/^\+[1-9]\d{1,14}$/, 'Phone must be in E.164 format')
    .nullable()
    .optional(),
  status: userStatusSchema.optional().default('active'),
  preferredLanguage: appLanguageSchema.optional().default('en'),
  preferredTheme: appThemeSchema.optional().default('dark'),
  activeProfileId: z.string().uuid().nullable().optional(),
});

/** Schema for updating user preferences */
export const userPreferencesSchema = z.object({
  preferredLanguage: appLanguageSchema.optional(),
  preferredTheme: appThemeSchema.optional(),
  activeProfileId: z.string().uuid().nullable().optional(),
});

/** Schema for updating user profile info */
export const userUpdateSchema = z.object({
  email: z.string().email('Invalid email address').optional(),
  phone: z
    .string()
    .regex(/^\+[1-9]\d{1,14}$/, 'Phone must be in E.164 format')
    .nullable()
    .optional(),
  preferredLanguage: appLanguageSchema.optional(),
  preferredTheme: appThemeSchema.optional(),
  activeProfileId: z.string().uuid().nullable().optional(),
});

/** Schema for user status change (admin only) */
export const userStatusChangeSchema = z.object({
  status: userStatusSchema,
  reason: z.string().max(500).optional(),
});

// =============================================================================
// Type Exports
// =============================================================================

export type UserInsertInput = z.infer<typeof userInsertSchema>;
export type UserPreferencesInput = z.infer<typeof userPreferencesSchema>;
export type UserUpdateInput = z.infer<typeof userUpdateSchema>;
export type UserStatusChangeInput = z.infer<typeof userStatusChangeSchema>;
