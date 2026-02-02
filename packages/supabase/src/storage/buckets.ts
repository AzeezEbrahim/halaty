/**
 * Storage Bucket Configuration
 *
 * Defines bucket names, size limits, and path helpers for Supabase Storage.
 */

// =============================================================================
// Bucket Names
// =============================================================================

export const STORAGE_BUCKETS = {
  /** User profile avatars - max 5MB per file */
  AVATARS: 'avatars',
  /** Medical documents (PDFs, reports) - max 50MB per file */
  DOCUMENTS: 'documents',
  /** Medical imaging files (DICOM, X-rays) - max 100MB per file */
  IMAGING: 'imaging',
  /** Medication photos - max 10MB per file */
  MEDICATIONS: 'medications',
  /** Thumbnail previews - max 1MB per file */
  THUMBNAILS: 'thumbnails',
} as const;

export type StorageBucket = (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS];

// =============================================================================
// Size Limits (in bytes)
// =============================================================================

export const BUCKET_SIZE_LIMITS = {
  [STORAGE_BUCKETS.AVATARS]: 5 * 1024 * 1024, // 5MB
  [STORAGE_BUCKETS.DOCUMENTS]: 50 * 1024 * 1024, // 50MB
  [STORAGE_BUCKETS.IMAGING]: 100 * 1024 * 1024, // 100MB
  [STORAGE_BUCKETS.MEDICATIONS]: 10 * 1024 * 1024, // 10MB
  [STORAGE_BUCKETS.THUMBNAILS]: 1 * 1024 * 1024, // 1MB
} as const;

// =============================================================================
// Allowed MIME Types
// =============================================================================

export const BUCKET_ALLOWED_TYPES = {
  [STORAGE_BUCKETS.AVATARS]: ['image/jpeg', 'image/png', 'image/webp'],
  [STORAGE_BUCKETS.DOCUMENTS]: [
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
    'image/tiff',
    'image/gif',
    'image/bmp',
  ],
  [STORAGE_BUCKETS.IMAGING]: [
    'application/dicom',
    'application/octet-stream', // DICOM files sometimes use this
    'image/jpeg',
    'image/png',
  ],
  [STORAGE_BUCKETS.MEDICATIONS]: ['image/jpeg', 'image/png', 'image/webp'],
  [STORAGE_BUCKETS.THUMBNAILS]: ['image/jpeg', 'image/png', 'image/webp'],
} as const;

// =============================================================================
// Path Helpers
// =============================================================================

/**
 * IMPORTANT: All path helpers use `authId` which is the Supabase auth.uid().
 * This is the external_auth_id from the users table, NOT the internal user.id.
 * Storage RLS policies use auth.uid() for path matching, so all paths must
 * start with the authenticated user's auth.uid().
 */

/**
 * Generate avatar path for a user.
 * Pattern: {authId}/avatar.{ext}
 *
 * @param authId - The Supabase auth.uid() (external_auth_id)
 */
export function getAvatarPath(authId: string, extension: string = 'jpg'): string {
  return `${authId}/avatar.${extension}`;
}

/**
 * Generate avatar path for a specific profile.
 * Pattern: {authId}/{profileId}/avatar.{ext}
 *
 * @param authId - The Supabase auth.uid() (external_auth_id)
 * @param profileId - The profile UUID
 */
export function getProfileAvatarPath(
  authId: string,
  profileId: string,
  extension: string = 'jpg'
): string {
  return `${authId}/${profileId}/avatar.${extension}`;
}

/**
 * Generate document path for a profile.
 * Pattern: {authId}/{profileId}/{documentId}.{ext}
 *
 * @param authId - The Supabase auth.uid() (external_auth_id)
 */
export function getDocumentPath(
  authId: string,
  profileId: string,
  documentId: string,
  extension: string = 'pdf'
): string {
  return `${authId}/${profileId}/${documentId}.${extension}`;
}

/**
 * Generate imaging path for a study.
 * Pattern: {authId}/{profileId}/imaging/{studyId}/{seriesId}/{instanceId}.{ext}
 *
 * @param authId - The Supabase auth.uid() (external_auth_id)
 */
export function getImagingPath(
  authId: string,
  profileId: string,
  studyId: string,
  seriesId: string,
  instanceId: string,
  extension: string = 'dcm'
): string {
  return `${authId}/${profileId}/imaging/${studyId}/${seriesId}/${instanceId}.${extension}`;
}

/**
 * Generate medication photo path.
 * Pattern: {authId}/{profileId}/medications/{medicationId}.{ext}
 *
 * @param authId - The Supabase auth.uid() (external_auth_id)
 */
export function getMedicationPath(
  authId: string,
  profileId: string,
  medicationId: string,
  extension: string = 'jpg'
): string {
  return `${authId}/${profileId}/medications/${medicationId}.${extension}`;
}

/**
 * Generate thumbnail path.
 * Pattern: {authId}/{profileId}/thumbnails/{recordType}/{recordId}.{ext}
 *
 * @param authId - The Supabase auth.uid() (external_auth_id)
 */
export function getThumbnailPath(
  authId: string,
  profileId: string,
  recordType: 'document' | 'imaging' | 'medication',
  recordId: string,
  extension: string = 'jpg'
): string {
  return `${authId}/${profileId}/thumbnails/${recordType}/${recordId}.${extension}`;
}

// =============================================================================
// Validation Helpers
// =============================================================================

/**
 * Validate file size for a bucket.
 */
export function validateFileSize(bucket: StorageBucket, sizeBytes: number): boolean {
  const limit = BUCKET_SIZE_LIMITS[bucket];
  return sizeBytes <= limit;
}

/**
 * Validate MIME type for a bucket.
 */
export function validateMimeType(bucket: StorageBucket, mimeType: string): boolean {
  const allowedTypes = BUCKET_ALLOWED_TYPES[bucket] as readonly string[];
  return allowedTypes.includes(mimeType);
}

/**
 * Get human-readable size limit for a bucket.
 */
export function getHumanReadableLimit(bucket: StorageBucket): string {
  const bytes = BUCKET_SIZE_LIMITS[bucket];
  if (bytes >= 1024 * 1024) {
    return `${bytes / (1024 * 1024)}MB`;
  }
  return `${bytes / 1024}KB`;
}
