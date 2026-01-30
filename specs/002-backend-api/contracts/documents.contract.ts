/**
 * Documents Server Actions & Queries Contract
 *
 * Actions: apps/web/lib/actions/documents.ts
 * Queries: apps/web/lib/queries/documents.ts
 *
 * These are the signatures for document management operations.
 */

import { z } from 'zod'

// ============================================================================
// Schemas
// ============================================================================

export const createDocumentSchema = z.object({
  title: z.string().min(1, 'Title is required').max(255),
  filePath: z.string().min(1, 'File path is required'),
  fileName: z.string().min(1),
  fileSizeBytes: z.number().max(52428800, 'File must be under 50MB'),
  fileFormat: z.enum(['pdf', 'jpg', 'png']),
  documentDate: z.string().optional(), // ISO date
  hospitalName: z.string().max(255).optional(),
  doctorName: z.string().max(255).optional(),
  notes: z.string().optional(),
  tags: z.array(z.string()).optional(),
})

export const updateDocumentSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  documentDate: z.string().optional(),
  hospitalName: z.string().max(255).optional(),
  doctorName: z.string().max(255).optional(),
  notes: z.string().optional(),
  tags: z.array(z.string()).optional(),
})

export const documentFiltersSchema = z.object({
  search: z.string().optional(),
  format: z.enum(['pdf', 'jpg', 'png']).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  tags: z.array(z.string()).optional(),
  sortBy: z.enum(['created_at', 'document_date', 'title']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
})

// ============================================================================
// Types
// ============================================================================

export type CreateDocumentInput = z.infer<typeof createDocumentSchema>
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>
export type DocumentFilters = z.infer<typeof documentFiltersSchema>

export type ActionError = {
  [key: string]: string[]
}

export type ActionResult<T = void> =
  | { success: true; data?: T }
  | { success: false; error: ActionError }

export interface Document {
  id: string
  profileId: string
  title: string
  filePath: string
  fileName: string
  fileSizeBytes: number
  fileFormat: 'pdf' | 'jpg' | 'png'
  documentDate: string | null
  hospitalName: string | null
  doctorName: string | null
  notes: string | null
  tags: string[]
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed'
  extractedText: string | null
  aiSummary: string | null
  thumbnailPath: string | null
  createdAt: string
  updatedAt: string
}

export interface DocumentWithUrl extends Document {
  fileUrl: string // Signed URL for viewing
  thumbnailUrl: string | null
}

export interface DocumentStats {
  totalCount: number
  totalSizeBytes: number
  byFormat: { format: string; count: number }[]
}

// ============================================================================
// Query Signatures (apps/web/lib/queries/documents.ts)
// ============================================================================

/**
 * Get all documents for the active profile.
 *
 * Supports filtering and sorting via DocumentFilters.
 * Returns documents with signed URLs for viewing.
 */
export async function getDocuments(
  filters?: DocumentFilters
): Promise<DocumentWithUrl[]> {
  throw new Error('Contract only')
}

/**
 * Get a single document by ID.
 *
 * Returns null if not found or not accessible.
 * Includes signed URL for viewing.
 */
export async function getDocument(documentId: string): Promise<DocumentWithUrl | null> {
  throw new Error('Contract only')
}

/**
 * Get document statistics for the active profile.
 */
export async function getDocumentStats(): Promise<DocumentStats> {
  throw new Error('Contract only')
}

// ============================================================================
// Action Signatures (apps/web/lib/actions/documents.ts)
// ============================================================================

/**
 * Create a document record after file upload.
 *
 * Flow:
 * 1. Get active profile from user
 * 2. Validate input with createDocumentSchema
 * 3. Verify file exists in storage at filePath
 * 4. Create document record
 * 5. Return document with signed URL
 *
 * Note: File is uploaded directly to Supabase Storage by client.
 * This action only creates the database record.
 */
export async function createDocument(formData: FormData): Promise<ActionResult<Document>> {
  throw new Error('Contract only')
}

/**
 * Update document metadata.
 *
 * Flow:
 * 1. Verify document belongs to current user's profile
 * 2. Validate input with updateDocumentSchema
 * 3. Update document fields
 * 4. Return updated document
 */
export async function updateDocument(
  documentId: string,
  formData: FormData
): Promise<ActionResult<Document>> {
  throw new Error('Contract only')
}

/**
 * Delete a document and its file.
 *
 * Flow:
 * 1. Verify document belongs to current user's profile
 * 2. Delete file from storage
 * 3. Delete thumbnail if exists
 * 4. Delete document record
 * 5. Revalidate documents path
 */
export async function deleteDocument(documentId: string): Promise<ActionResult> {
  throw new Error('Contract only')
}

// ============================================================================
// Upload Helper Contract (apps/web/hooks/use-upload.ts)
// ============================================================================

/**
 * useDocumentUpload hook
 *
 * Handles direct upload to Supabase Storage with progress tracking.
 *
 * Usage:
 * ```tsx
 * const { upload, progress, uploading, error } = useDocumentUpload()
 *
 * const handleFile = async (file: File) => {
 *   const { filePath, error } = await upload(file)
 *   if (error) return
 *
 *   // Create document record
 *   await createDocument({
 *     title: file.name,
 *     filePath,
 *     fileName: file.name,
 *     fileSizeBytes: file.size,
 *     fileFormat: getFormat(file.type),
 *   })
 * }
 * ```
 *
 * Storage path: {auth.uid()}/{profileId}/{documentId}.{ext}
 */
export interface UseDocumentUpload {
  upload: (file: File) => Promise<{ filePath: string; error?: string }>
  progress: number
  uploading: boolean
  error: string | null
}

// ============================================================================
// Component Contract (apps/web/components/document-upload.tsx)
// ============================================================================

/**
 * DocumentUpload component
 *
 * Features:
 * - Drag and drop file selection
 * - File type validation (PDF, JPG, PNG)
 * - File size validation (max 50MB)
 * - Upload progress indicator
 * - Metadata form (title, date, hospital, doctor, notes, tags)
 * - Calls createDocument action after upload success
 *
 * Props:
 * - onSuccess?: (document: Document) => void
 * - onCancel?: () => void
 */

// ============================================================================
// Component Contract (apps/web/components/document-viewer.tsx)
// ============================================================================

/**
 * DocumentViewer component
 *
 * Features:
 * - PDF viewer (iframe or react-pdf)
 * - Image viewer with zoom
 * - Download button
 * - Metadata display (title, date, hospital, doctor, notes)
 * - Edit metadata inline
 * - Delete with confirmation
 *
 * Props:
 * - document: DocumentWithUrl
 * - onUpdate?: (document: Document) => void
 * - onDelete?: () => void
 */
