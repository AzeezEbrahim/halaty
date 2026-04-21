import { z } from 'zod';

// Must match DOSAGE_UNITS and FREQUENCY_UNITS in medication.ts and DB constraints
const VALID_DOSAGE_UNITS = [
  'mg', 'g', 'mcg', 'ml', 'IU',
  'tablet', 'capsule', 'drop', 'puff', 'patch', 'unit',
] as const;

const VALID_FREQUENCY_UNITS = [
  'hour', 'day', 'week', 'month', 'year', 'as_needed',
] as const;

// =============================================================================
// Medication Schemas
// =============================================================================

/** Schema for creating a new medication */
export const medicationInsertSchema = z.object({
  profileId: z.string().uuid(),
  name: z
    .string()
    .min(1, 'Medication name is required')
    .max(255, 'Medication name must be 255 characters or less'),
  dosageAmount: z.coerce.number().positive().nullable().optional(),
  dosageUnit: z.enum(VALID_DOSAGE_UNITS).nullable().optional(),
  frequencyCount: z.coerce.number().int().min(1).nullable().optional(),
  frequencyUnit: z.enum(VALID_FREQUENCY_UNITS).nullable().optional(),
  instructions: z.string().max(1000).optional().default(''),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  isActive: z.boolean().optional().default(true),
  photoPath: z.string().nullable().optional(),
  prescribedBy: z.string().max(255).nullable().optional(),
  prescribedFor: z.string().max(255).nullable().optional(),
});

/** Schema for updating a medication */
export const medicationUpdateSchema = z.object({
  name: z
    .string()
    .min(1, 'Medication name is required')
    .max(255, 'Medication name must be 255 characters or less')
    .optional(),
  dosageAmount: z.coerce.number().positive().nullable().optional(),
  dosageUnit: z.enum(VALID_DOSAGE_UNITS).nullable().optional(),
  frequencyCount: z.coerce.number().int().min(1).nullable().optional(),
  frequencyUnit: z.enum(VALID_FREQUENCY_UNITS).nullable().optional(),
  instructions: z.string().max(1000).optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  isActive: z.boolean().optional(),
  photoPath: z.string().nullable().optional(),
  prescribedBy: z.string().max(255).nullable().optional(),
  prescribedFor: z.string().max(255).nullable().optional(),
});

/** Schema for toggling medication active status */
export const medicationToggleActiveSchema = z.object({
  isActive: z.boolean(),
});

/** Schema for bulk medication operations */
export const medicationBulkUpdateSchema = z.object({
  ids: z.array(z.string().uuid()).min(1),
  isActive: z.boolean().optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
});

// =============================================================================
// Validation Refinements
// =============================================================================

/** Refine schema to ensure end date is after start date */
export const medicationDateRangeSchema = medicationInsertSchema.refine(
  (data) => {
    if (data.startDate && data.endDate) {
      return new Date(data.endDate) >= new Date(data.startDate);
    }
    return true;
  },
  {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  }
);

// =============================================================================
// Type Exports
// =============================================================================

export type MedicationInsertInput = z.infer<typeof medicationInsertSchema>;
export type MedicationUpdateInput = z.infer<typeof medicationUpdateSchema>;
export type MedicationToggleActiveInput = z.infer<typeof medicationToggleActiveSchema>;
export type MedicationBulkUpdateInput = z.infer<typeof medicationBulkUpdateSchema>;
