/**
 * Medications Server Actions & Queries Contract
 *
 * Actions: apps/web/lib/actions/medications.ts
 * Queries: apps/web/lib/queries/medications.ts
 *
 * These are the signatures for medication tracking operations.
 */

import { z } from 'zod'

// ============================================================================
// Schemas
// ============================================================================

export const createMedicationSchema = z.object({
  name: z.string().min(1, 'Medication name is required').max(255),
  dosage: z.string().max(100).optional(),
  frequency: z.string().max(100).optional(),
  instructions: z.string().optional(),
  startDate: z.string().optional(), // ISO date
  endDate: z.string().optional(), // ISO date
  isActive: z.boolean().default(true),
  prescribedBy: z.string().max(255).optional(),
  prescribedFor: z.string().max(255).optional(),
}).refine(
  (data) => {
    if (data.startDate && data.endDate) {
      return new Date(data.startDate) <= new Date(data.endDate)
    }
    return true
  },
  {
    message: 'End date must be after start date',
    path: ['endDate'],
  }
)

export const updateMedicationSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  dosage: z.string().max(100).optional(),
  frequency: z.string().max(100).optional(),
  instructions: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  prescribedBy: z.string().max(255).optional(),
  prescribedFor: z.string().max(255).optional(),
})

export const medicationFiltersSchema = z.object({
  search: z.string().optional(),
  isActive: z.boolean().optional(),
  sortBy: z.enum(['created_at', 'name', 'start_date']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
})

// ============================================================================
// Types
// ============================================================================

export type CreateMedicationInput = z.infer<typeof createMedicationSchema>
export type UpdateMedicationInput = z.infer<typeof updateMedicationSchema>
export type MedicationFilters = z.infer<typeof medicationFiltersSchema>

export type ActionError = {
  [key: string]: string[]
}

export type ActionResult<T = void> =
  | { success: true; data?: T }
  | { success: false; error: ActionError }

export interface Medication {
  id: string
  profileId: string
  name: string
  dosage: string | null
  frequency: string | null
  instructions: string | null
  startDate: string | null
  endDate: string | null
  isActive: boolean
  photoPath: string | null
  prescribedBy: string | null
  prescribedFor: string | null
  createdAt: string
  updatedAt: string
}

export interface MedicationWithPhoto extends Medication {
  photoUrl: string | null // Signed URL
}

export interface MedicationStats {
  activeCount: number
  inactiveCount: number
  totalCount: number
}

// ============================================================================
// Query Signatures (apps/web/lib/queries/medications.ts)
// ============================================================================

/**
 * Get all medications for the active profile.
 *
 * By default returns active medications first, then inactive.
 * Supports filtering by active status and search.
 */
export async function getMedications(
  filters?: MedicationFilters
): Promise<MedicationWithPhoto[]> {
  throw new Error('Contract only')
}

/**
 * Get a single medication by ID.
 *
 * Returns null if not found or not accessible.
 */
export async function getMedication(
  medicationId: string
): Promise<MedicationWithPhoto | null> {
  throw new Error('Contract only')
}

/**
 * Get medication statistics for the active profile.
 */
export async function getMedicationStats(): Promise<MedicationStats> {
  throw new Error('Contract only')
}

// ============================================================================
// Action Signatures (apps/web/lib/actions/medications.ts)
// ============================================================================

/**
 * Create a new medication record.
 *
 * Flow:
 * 1. Get active profile from user
 * 2. Validate input with createMedicationSchema
 * 3. Create medication record
 * 4. Return medication
 */
export async function createMedication(
  formData: FormData
): Promise<ActionResult<Medication>> {
  throw new Error('Contract only')
}

/**
 * Update medication details.
 *
 * Flow:
 * 1. Verify medication belongs to current user's profile
 * 2. Validate input with updateMedicationSchema
 * 3. Update medication fields
 * 4. Return updated medication
 */
export async function updateMedication(
  medicationId: string,
  formData: FormData
): Promise<ActionResult<Medication>> {
  throw new Error('Contract only')
}

/**
 * Toggle medication active status.
 *
 * Flow:
 * 1. Verify medication belongs to current user's profile
 * 2. Toggle isActive field
 * 3. Return updated medication
 *
 * This is a convenience action for quick status toggle
 * without needing full form data.
 */
export async function toggleMedicationActive(
  medicationId: string
): Promise<ActionResult<Medication>> {
  throw new Error('Contract only')
}

/**
 * Delete a medication.
 *
 * Flow:
 * 1. Verify medication belongs to current user's profile
 * 2. Delete photo from storage if exists
 * 3. Delete medication record
 * 4. Revalidate medications path
 */
export async function deleteMedication(medicationId: string): Promise<ActionResult> {
  throw new Error('Contract only')
}

/**
 * Upload or update medication photo.
 *
 * Flow:
 * 1. Verify medication belongs to current user's profile
 * 2. Validate file (image type, max 10MB)
 * 3. Delete old photo if exists
 * 4. Upload new photo: {auth.uid()}/{profileId}/{medicationId}.{ext}
 * 5. Update medication.photo_path
 * 6. Return signed URL
 */
export async function uploadMedicationPhoto(
  medicationId: string,
  formData: FormData
): Promise<ActionResult<{ photoUrl: string }>> {
  throw new Error('Contract only')
}

/**
 * Remove medication photo.
 *
 * Flow:
 * 1. Verify medication belongs to current user's profile
 * 2. Delete photo from storage
 * 3. Set medication.photo_path to null
 */
export async function removeMedicationPhoto(
  medicationId: string
): Promise<ActionResult> {
  throw new Error('Contract only')
}

// ============================================================================
// Component Contract (apps/web/components/medication-form.tsx)
// ============================================================================

/**
 * MedicationForm component
 *
 * Used for both creating and editing medications.
 *
 * Fields:
 * - name (required)
 * - dosage
 * - frequency (common options + custom)
 * - instructions (textarea)
 * - startDate (date picker)
 * - endDate (date picker, must be after startDate)
 * - isActive (toggle, default true)
 * - prescribedBy
 * - prescribedFor
 * - photo (optional upload)
 *
 * Props:
 * - medication?: Medication (for edit mode)
 * - onSuccess?: (medication: Medication) => void
 * - onCancel?: () => void
 */

/**
 * MedicationCard component
 *
 * Displays medication in list view.
 *
 * Features:
 * - Photo thumbnail (or pill icon placeholder)
 * - Name and dosage
 * - Frequency badge
 * - Active/inactive status indicator
 * - Quick toggle active button
 * - Edit and delete actions
 *
 * Props:
 * - medication: MedicationWithPhoto
 * - onToggle?: () => void
 * - onEdit?: () => void
 * - onDelete?: () => void
 */

/**
 * MedicationList component
 *
 * Displays all medications for active profile.
 *
 * Features:
 * - Grouped by active/inactive status
 * - Search filter
 * - Sort options (name, date, created)
 * - Empty state with "Add medication" CTA
 *
 * Props:
 * - medications: MedicationWithPhoto[]
 * - onAdd?: () => void
 */
