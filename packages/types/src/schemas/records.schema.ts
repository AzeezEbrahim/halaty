import { z } from 'zod';
import {
  BUCKET_SIZE_LIMITS,
  STORAGE_BUCKETS,
  getHumanReadableLimit,
} from '@workspace/supabase/storage';

const DOCUMENT_MAX_BYTES = BUCKET_SIZE_LIMITS[STORAGE_BUCKETS.DOCUMENTS];
const DOCUMENT_MAX_LABEL = getHumanReadableLimit(STORAGE_BUCKETS.DOCUMENTS);

// =============================================================================
// Enum Schemas
// =============================================================================

export const recordTypeSchema = z.enum(['document', 'imaging', 'lab_result', 'vital_sign', 'medication']);

// =============================================================================
// Reusable Tag Schema
// =============================================================================

/**
 * Tag validation schema with normalization.
 * - Allows alphanumeric, spaces, hyphens, underscores
 * - Trims whitespace
 * - Converts to lowercase for consistency
 * - Removes duplicates
 * - Max 50 chars per tag, max 20 tags total
 */
const tagStringSchema = z
  .string()
  .min(1, 'Tag cannot be empty')
  .max(50, 'Tag must be 50 characters or less')
  .regex(
    /^[\p{L}\p{N}\s\-_]+$/u,
    'Tags can only contain letters, numbers, spaces, hyphens, and underscores'
  )
  .transform((tag) => tag.trim().toLowerCase());

export const tagsSchema = z
  .array(tagStringSchema)
  .max(20, 'Maximum 20 tags allowed')
  .transform((tags) => [...new Set(tags)]) // Remove duplicates
  .optional()
  .default([]);

export const tagsUpdateSchema = z
  .array(tagStringSchema)
  .max(20, 'Maximum 20 tags allowed')
  .transform((tags) => [...new Set(tags)]) // Remove duplicates
  .optional();

export const documentFormatSchema = z.enum([
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'heic',
  'heif',
  'tiff',
  'tif',
  'gif',
  'bmp',
]);
// Must match database enum: imaging_modality
export const imagingModalitySchema = z.enum([
  'CT',
  'MRI',
  'XRAY',
  'US',
  'PET',
  'MAMMO',
  'OTHER',
]);
export const processingStatusSchema = z.enum(['pending', 'processing', 'completed', 'failed']);

// =============================================================================
// Document Schemas
// =============================================================================

/** Schema for creating a new document */
export const documentInsertSchema = z.object({
  profileId: z.string().uuid(),
  title: z
    .string()
    .min(1, 'Title is required')
    .max(255, 'Title must be 255 characters or less'),
  filePath: z.string().min(1),
  fileName: z.string().min(1).max(255),
  fileSizeBytes: z
    .number()
    .int()
    .positive('File size must be positive')
    .max(DOCUMENT_MAX_BYTES, `File size must be ${DOCUMENT_MAX_LABEL} or less`),
  fileFormat: documentFormatSchema,
  documentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  hospitalName: z.string().max(255).nullable().optional(),
  doctorName: z.string().max(255).nullable().optional(),
  notes: z.string().max(2000).optional().default(''),
  tags: tagsSchema,
});

/** Schema for updating a document */
export const documentUpdateSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(255, 'Title must be 255 characters or less')
    .optional(),
  documentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  hospitalName: z.string().max(255).nullable().optional(),
  doctorName: z.string().max(255).nullable().optional(),
  notes: z.string().max(2000).optional(),
  tags: tagsUpdateSchema,
});

// =============================================================================
// Imaging Schemas
// =============================================================================

/** Schema for creating a new imaging study */
export const imagingStudyInsertSchema = z.object({
  profileId: z.string().uuid(),
  title: z
    .string()
    .min(1, 'Title is required')
    .max(255, 'Title must be 255 characters or less'),
  studyInstanceUid: z.string().min(1),
  studyDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  modality: imagingModalitySchema,
  bodyPart: z.string().max(100).nullable().optional(),
  folderPath: z.string().min(1),
});

/** Schema for updating an imaging study */
export const imagingStudyUpdateSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(255, 'Title must be 255 characters or less')
    .optional(),
  studyDate: z
    .union([
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
      z.literal(''),
      z.null(),
    ])
    .transform((val) => (val === '' ? null : val))
    .optional(),
  bodyPart: z
    .union([z.string().max(100), z.literal(''), z.null()])
    .transform((val) => (val === '' ? null : val))
    .optional(),
});

// =============================================================================
// Lab Result Schemas
// =============================================================================

/** Schema for creating a new lab result */
export const labResultInsertSchema = z.object({
  documentId: z.string().uuid(),
  profileId: z.string().uuid(),
  testName: z.string().min(1).max(255),
  testCode: z.string().max(50).nullable().optional(),
  value: z.number(),
  unit: z.string().min(1).max(50),
  referenceMin: z.number().nullable().optional(),
  referenceMax: z.number().nullable().optional(),
  isAbnormal: z.boolean().optional().default(false),
  isCritical: z.boolean().optional().default(false),
  testDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  extractionConfidence: z.number().min(0).max(1).nullable().optional(),
  verifiedByUser: z.boolean().optional().default(false),
});

/** Schema for updating a lab result (user verification) */
export const labResultUpdateSchema = z.object({
  value: z.number().optional(),
  unit: z.string().min(1).max(50).optional(),
  referenceMin: z.number().nullable().optional(),
  referenceMax: z.number().nullable().optional(),
  isAbnormal: z.boolean().optional(),
  isCritical: z.boolean().optional(),
  testDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  verifiedByUser: z.boolean().optional(),
  needsReview: z.boolean().optional(),
  aiNotes: z.string().nullable().optional(),
});

// =============================================================================
// Vital Sign Schemas
// =============================================================================

export const vitalTypeSchema = z.enum([
  'blood_pressure',
  'heart_rate',
  'temperature',
  'respiratory_rate',
  'oxygen_saturation',
  'weight',
  'height',
  'bmi',
]);

/** Schema for creating a new vital sign */
export const vitalSignInsertSchema = z.object({
  profileId: z.string().uuid(),
  documentId: z.string().uuid().nullable().optional(),
  vitalType: z.string().min(1).max(50),
  valuePrimary: z.number(),
  valueSecondary: z.number().nullable().optional(),
  unit: z.string().min(1).max(20),
  measurementDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  measurementMethod: z.string().max(50).nullable().optional(),
  notes: z.string().max(500).optional().default(''),
});

/** Schema for updating a vital sign */
export const vitalSignUpdateSchema = z.object({
  valuePrimary: z.number().optional(),
  valueSecondary: z.number().nullable().optional(),
  unit: z.string().min(1).max(20).optional(),
  measurementDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional(),
  measurementMethod: z.string().max(50).nullable().optional(),
  notes: z.string().max(500).optional(),
});

// =============================================================================
// Type Exports
// =============================================================================

export type DocumentInsertInput = z.infer<typeof documentInsertSchema>;
export type DocumentUpdateInput = z.infer<typeof documentUpdateSchema>;
export type ImagingStudyInsertInput = z.infer<typeof imagingStudyInsertSchema>;
export type ImagingStudyUpdateInput = z.infer<typeof imagingStudyUpdateSchema>;
export type LabResultInsertInput = z.infer<typeof labResultInsertSchema>;
export type LabResultUpdateInput = z.infer<typeof labResultUpdateSchema>;
export type VitalSignInsertInput = z.infer<typeof vitalSignInsertSchema>;
export type VitalSignUpdateInput = z.infer<typeof vitalSignUpdateSchema>;
