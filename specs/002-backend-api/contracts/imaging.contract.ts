/**
 * Imaging Server Actions & Queries Contract
 *
 * Actions: apps/web/lib/actions/imaging.ts
 * Queries: apps/web/lib/queries/imaging.ts
 *
 * These are the signatures for DICOM imaging operations.
 */

import { z } from 'zod'

// ============================================================================
// Schemas
// ============================================================================

export const createImagingStudySchema = z.object({
  title: z.string().min(1, 'Title is required').max(255),
  studyInstanceUid: z.string().optional(), // Can be auto-generated
  studyDate: z.string().optional(), // ISO date
  modality: z.enum(['CT', 'MRI', 'XRAY', 'US', 'PET', 'MAMMO', 'OTHER']),
  bodyPart: z.string().max(100).optional(),
  folderPath: z.string().min(1),
  totalSizeBytes: z.number(),
})

export const updateImagingStudySchema = z.object({
  title: z.string().min(1).max(255).optional(),
  studyDate: z.string().optional(),
  bodyPart: z.string().max(100).optional(),
})

export const imagingFiltersSchema = z.object({
  search: z.string().optional(),
  modality: z.enum(['CT', 'MRI', 'XRAY', 'US', 'PET', 'MAMMO', 'OTHER']).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  sortBy: z.enum(['created_at', 'study_date', 'title']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
})

// ============================================================================
// Types
// ============================================================================

export type CreateImagingStudyInput = z.infer<typeof createImagingStudySchema>
export type UpdateImagingStudyInput = z.infer<typeof updateImagingStudySchema>
export type ImagingFilters = z.infer<typeof imagingFiltersSchema>

export type ActionError = {
  [key: string]: string[]
}

export type ActionResult<T = void> =
  | { success: true; data?: T }
  | { success: false; error: ActionError }

export interface ImagingStudy {
  id: string
  profileId: string
  title: string
  studyInstanceUid: string
  studyDate: string | null
  modality: 'CT' | 'MRI' | 'XRAY' | 'US' | 'PET' | 'MAMMO' | 'OTHER'
  bodyPart: string | null
  seriesCount: number
  imageCount: number
  folderPath: string
  totalSizeBytes: number
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed'
  aiSummary: string | null
  createdAt: string
  updatedAt: string
}

export interface ImagingSeries {
  id: string
  studyId: string
  seriesInstanceUid: string
  seriesNumber: number
  modality: string | null
  imageCount: number
  createdAt: string
}

export interface ImagingInstance {
  id: string
  seriesId: string
  sopInstanceUid: string
  instanceNumber: number
  filePath: string
  width: number | null
  height: number | null
  fileUrl?: string // Signed URL
  createdAt: string
}

export interface ImagingStudyWithSeries extends ImagingStudy {
  series: (ImagingSeries & { instances: ImagingInstance[] })[]
}

export interface ImagingStats {
  totalStudies: number
  totalSizeBytes: number
  byModality: { modality: string; count: number }[]
}

// ============================================================================
// Query Signatures (apps/web/lib/queries/imaging.ts)
// ============================================================================

/**
 * Get all imaging studies for the active profile.
 *
 * Returns studies with basic info (no series/instances).
 */
export async function getImagingStudies(
  filters?: ImagingFilters
): Promise<ImagingStudy[]> {
  throw new Error('Contract only')
}

/**
 * Get a single imaging study with all series and instances.
 *
 * Returns null if not found or not accessible.
 * Includes signed URLs for DICOM files.
 */
export async function getImagingStudy(
  studyId: string
): Promise<ImagingStudyWithSeries | null> {
  throw new Error('Contract only')
}

/**
 * Get imaging statistics for the active profile.
 */
export async function getImagingStats(): Promise<ImagingStats> {
  throw new Error('Contract only')
}

// ============================================================================
// Action Signatures (apps/web/lib/actions/imaging.ts)
// ============================================================================

/**
 * Create an imaging study record.
 *
 * Flow:
 * 1. Get active profile from user
 * 2. Validate input with createImagingStudySchema
 * 3. Generate studyInstanceUid if not provided
 * 4. Create imaging_studies record
 * 5. Return study
 *
 * Note: This creates the study container. Series and instances
 * are created via uploadImagingInstance after DICOM parsing.
 */
export async function createImagingStudy(
  formData: FormData
): Promise<ActionResult<ImagingStudy>> {
  throw new Error('Contract only')
}

/**
 * Upload a DICOM instance to an existing study.
 *
 * Flow:
 * 1. Verify study belongs to current user's profile
 * 2. Parse DICOM metadata from file (seriesUid, instanceUid, etc.)
 * 3. Upload file to storage: {auth.uid()}/{profileId}/{studyId}/{seriesId}/{instanceId}.dcm
 * 4. Create or get series record (by seriesInstanceUid)
 * 5. Create instance record
 * 6. Update study counts (seriesCount, imageCount, totalSizeBytes)
 * 7. Return instance
 *
 * DICOM Parsing:
 * - Use dicom-parser library on client to extract metadata
 * - Pass metadata in formData along with file
 */
export async function uploadImagingInstance(
  studyId: string,
  formData: FormData
): Promise<ActionResult<ImagingInstance>> {
  throw new Error('Contract only')
}

/**
 * Update imaging study metadata.
 *
 * Flow:
 * 1. Verify study belongs to current user's profile
 * 2. Validate input with updateImagingStudySchema
 * 3. Update study fields
 * 4. Return updated study
 */
export async function updateImagingStudy(
  studyId: string,
  formData: FormData
): Promise<ActionResult<ImagingStudy>> {
  throw new Error('Contract only')
}

/**
 * Delete an imaging study and all files.
 *
 * Flow:
 * 1. Verify study belongs to current user's profile
 * 2. Delete all instance files from storage (folder path)
 * 3. Delete all instances, series, then study (cascade should handle this)
 * 4. Revalidate imaging path
 */
export async function deleteImagingStudy(studyId: string): Promise<ActionResult> {
  throw new Error('Contract only')
}

// ============================================================================
// Component Contract (apps/web/components/dicom-viewer.tsx)
// ============================================================================

/**
 * DicomViewer component
 *
 * Uses DWV (DICOM Web Viewer) library for rendering.
 *
 * Features:
 * - Load DICOM from signed URL
 * - Zoom (scroll wheel, buttons)
 * - Pan (drag)
 * - Window/level adjustment (right-click drag or sliders)
 * - Series navigation (if multiple series)
 * - Instance navigation (slider or arrows)
 * - Reset view button
 * - Full-screen mode
 *
 * Implementation:
 * - Dynamic import with ssr: false (DWV needs browser APIs)
 * - Web workers in public/assets/ for DICOM parsing
 * - Loading state while DICOM loads
 * - Error state for invalid/corrupted files
 *
 * Props:
 * - study: ImagingStudyWithSeries
 * - initialSeriesIndex?: number
 * - initialInstanceIndex?: number
 * - onClose?: () => void
 */

/**
 * DicomViewer internal implementation
 *
 * ```tsx
 * // components/dicom-viewer.tsx
 * 'use client'
 *
 * import dynamic from 'next/dynamic'
 *
 * const DWVComponent = dynamic(() => import('./dwv-component'), {
 *   ssr: false,
 *   loading: () => <DicomViewerSkeleton />
 * })
 *
 * export function DicomViewer({ study }: Props) {
 *   const [activeSeries, setActiveSeries] = useState(0)
 *   const [activeInstance, setActiveInstance] = useState(0)
 *
 *   const currentInstance = study.series[activeSeries]?.instances[activeInstance]
 *
 *   return (
 *     <div className="relative">
 *       <DWVComponent fileUrl={currentInstance?.fileUrl} />
 *       <SeriesNav series={study.series} active={activeSeries} onChange={setActiveSeries} />
 *       <InstanceSlider
 *         count={study.series[activeSeries]?.imageCount}
 *         active={activeInstance}
 *         onChange={setActiveInstance}
 *       />
 *       <ViewerControls />
 *     </div>
 *   )
 * }
 * ```
 */
