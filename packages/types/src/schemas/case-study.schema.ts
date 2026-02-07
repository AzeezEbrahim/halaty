import { z } from 'zod';

// =============================================================================
// Enum Schemas
// =============================================================================

export const shareStatusSchema = z.enum(['active', 'expired', 'revoked']);
export const sharedViaSchema = z.enum(['link', 'qr', 'email']);

// =============================================================================
// Case Study Schemas
// =============================================================================

/** Schema for creating a new case study */
export const caseStudyInsertSchema = z.object({
  profileId: z.string().uuid(),
  title: z
    .string()
    .min(1, 'Title is required')
    .max(255, 'Title must be 255 characters or less'),
  description: z.string().max(2000).optional().default(''),
  patientDisplayName: z
    .string()
    .min(1, 'Patient display name is required')
    .max(255, 'Patient display name must be 255 characters or less'),
  chiefComplaint: z.string().max(1000).nullable().optional(),
  historySummary: z.string().max(5000).nullable().optional(),
});

/** Schema for updating a case study */
export const caseStudyUpdateSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(255, 'Title must be 255 characters or less')
    .optional(),
  description: z.string().max(2000).optional(),
  patientDisplayName: z
    .string()
    .min(1, 'Patient display name is required')
    .max(255, 'Patient display name must be 255 characters or less')
    .optional(),
  chiefComplaint: z.string().max(1000).nullable().optional(),
  historySummary: z.string().max(5000).nullable().optional(),
});

// =============================================================================
// Case Study Item Schemas
// =============================================================================

/** Schema for adding an item to a case study */
export const caseStudyItemInsertSchema = z
  .object({
    caseStudyId: z.string().uuid(),
    documentId: z.string().uuid().nullable().optional(),
    imagingStudyId: z.string().uuid().nullable().optional(),
    displayOrder: z.number().int().positive().optional().default(1),
    contextNotes: z.string().max(1000).optional().default(''),
    includeAiSummary: z.boolean().optional().default(true),
    includeExtractedData: z.boolean().optional().default(true),
  })
  .refine(
    (data) => data.documentId || data.imagingStudyId,
    'Either documentId or imagingStudyId is required'
  );

/** Schema for updating case study item order */
export const caseStudyItemReorderSchema = z.object({
  caseStudyId: z.string().uuid(),
  itemIds: z.array(z.string().uuid()).min(1, 'At least one item is required'),
});

/** Schema for updating a case study item */
export const caseStudyItemUpdateSchema = z.object({
  contextNotes: z.string().max(1000).optional(),
  includeAiSummary: z.boolean().optional(),
  includeExtractedData: z.boolean().optional(),
});

// =============================================================================
// Share Schemas
// =============================================================================

/** Schema for creating a new share */
export const shareInsertSchema = z
  .object({
    caseStudyId: z.string().uuid(),
    requiresPassword: z.boolean().optional().default(false),
    password: z
      .string()
      .min(4, 'Password must be at least 4 characters')
      .max(100)
      .optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    sharedVia: sharedViaSchema.optional().default('link'),
  })
  .refine(
    (data) => !data.requiresPassword || data.password,
    'Password is required when password protection is enabled'
  );

/** Schema for updating a share */
export const shareUpdateSchema = z
  .object({
    requiresPassword: z.boolean().optional(),
    password: z
      .string()
      .min(4, 'Password must be at least 4 characters')
      .max(100)
      .optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    status: shareStatusSchema.optional(),
  })
  .refine(
    (data) => {
      // If enabling password protection, password must be provided
      if (data.requiresPassword === true && !data.password) {
        return false;
      }
      return true;
    },
    'Password is required when enabling password protection'
  );

/** Schema for verifying share password */
export const shareVerifyPasswordSchema = z.object({
  password: z.string().min(1, 'Password is required'),
});

// =============================================================================
// Type Exports
// =============================================================================

export type ShareStatus = z.infer<typeof shareStatusSchema>;
export type SharedVia = z.infer<typeof sharedViaSchema>;

export type CaseStudyInsertInput = z.infer<typeof caseStudyInsertSchema>;
export type CaseStudyUpdateInput = z.infer<typeof caseStudyUpdateSchema>;
export type CaseStudyItemInsertInput = z.infer<typeof caseStudyItemInsertSchema>;
export type CaseStudyItemReorderInput = z.infer<typeof caseStudyItemReorderSchema>;
export type CaseStudyItemUpdateInput = z.infer<typeof caseStudyItemUpdateSchema>;
export type ShareInsertInput = z.infer<typeof shareInsertSchema>;
export type ShareUpdateInput = z.infer<typeof shareUpdateSchema>;
export type ShareVerifyPasswordInput = z.infer<typeof shareVerifyPasswordSchema>;
