import { z } from 'zod';

// =============================================================================
// Enum Schemas
// =============================================================================

export const profileTypeSchema = z.enum(['owner', 'family_member']);
export const genderSchema = z.enum(['male', 'female', 'other']);
export const relationshipSchema = z.enum([
  'self',
  'spouse',
  'child',
  'parent',
  'sibling',
  'other',
]);

// =============================================================================
// Helper Schemas
// =============================================================================

const bloodTypeRegex = /^(A|B|AB|O)[+-]$/;
export const bloodTypeSchema = z
  .string()
  .regex(bloodTypeRegex, 'Invalid blood type (e.g., A+, O-)')
  .nullable();

const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;
export const avatarColorSchema = z
  .string()
  .refine(
    (val) => hexColorRegex.test(val) || val.startsWith('https://'),
    'Must be a hex color (e.g., #FF5733) or URL'
  )
  .nullable();

// =============================================================================
// Profile Schemas
// =============================================================================

/** Schema for creating a new profile */
export const profileInsertSchema = z.object({
  userId: z.string().uuid(),
  profileType: profileTypeSchema,
  relationship: relationshipSchema,
  firstName: z
    .string()
    .min(1, 'First name is required')
    .max(100, 'First name must be 100 characters or less'),
  lastName: z.string().max(100, 'Last name must be 100 characters or less').optional().default(''),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  gender: genderSchema.nullable().optional(),
  avatarUrl: z.string().url().nullable().optional(),
  avatarColor: avatarColorSchema.optional(),
  heightCm: z.number().min(0).max(300).nullable().optional(),
  weightKg: z.number().min(0).max(500).nullable().optional(),
  bloodType: bloodTypeSchema.optional(),
  allergies: z.array(z.string().max(100)).optional().default([]),
  chronicConditions: z.array(z.string().max(100)).optional().default([]),
  importantNotes: z.string().max(2000).optional().default(''),
  isSmoker: z.boolean().optional().default(false),
  isNicotineUser: z.boolean().optional().default(false),
  familyChronicDiseases: z.array(z.string().max(100)).optional().default([]),
  displayOrder: z.number().int().positive().optional().default(1),
});

/** Schema for updating an existing profile */
export const profileUpdateSchema = z.object({
  firstName: z
    .string()
    .min(1, 'First name is required')
    .max(100, 'First name must be 100 characters or less')
    .optional(),
  lastName: z.string().max(100, 'Last name must be 100 characters or less').optional(),
  relationship: relationshipSchema.optional(),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  gender: genderSchema.nullable().optional(),
  avatarUrl: z.string().url().nullable().optional(),
  avatarColor: avatarColorSchema.optional(),
  heightCm: z.number().min(0).max(300).nullable().optional(),
  weightKg: z.number().min(0).max(500).nullable().optional(),
  bloodType: bloodTypeSchema.optional(),
  allergies: z.array(z.string().max(100)).optional(),
  chronicConditions: z.array(z.string().max(100)).optional(),
  importantNotes: z.string().max(2000).optional(),
  isSmoker: z.boolean().optional(),
  isNicotineUser: z.boolean().optional(),
  familyChronicDiseases: z.array(z.string().max(100)).optional(),
  displayOrder: z.number().int().positive().optional(),
});

/** Schema for profile medical info only */
export const profileMedicalInfoSchema = z.object({
  heightCm: z.number().min(0).max(300).nullable().optional(),
  weightKg: z.number().min(0).max(500).nullable().optional(),
  bloodType: bloodTypeSchema.optional(),
  allergies: z.array(z.string().max(100)).optional(),
  chronicConditions: z.array(z.string().max(100)).optional(),
  importantNotes: z.string().max(2000).optional(),
  isSmoker: z.boolean().optional(),
  isNicotineUser: z.boolean().optional(),
  familyChronicDiseases: z.array(z.string().max(100)).optional(),
});

/** Schema for reordering profiles */
export const profileReorderSchema = z.array(
  z.object({
    id: z.string().uuid(),
    displayOrder: z.number().int().positive(),
  })
);

// =============================================================================
// Type Exports
// =============================================================================

export type ProfileInsertInput = z.infer<typeof profileInsertSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type ProfileMedicalInfoInput = z.infer<typeof profileMedicalInfoSchema>;
export type ProfileReorderInput = z.infer<typeof profileReorderSchema>;
