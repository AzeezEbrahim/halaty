'use server';

/**
 * Pre-Upload Limit Check
 *
 * Server action called from client components BEFORE uploading files to storage.
 * This prevents users from uploading files that would exceed their plan limits.
 */

import { createServerClient } from '@workspace/supabase/server';
import { checkDocumentLimit, checkImagingLimit, checkStorageLimit, checkProfileRestriction } from '@/lib/queries/limits';

export interface UploadLimitCheckResult {
  canUpload: boolean;
  reason?: string;
  recordUsage?: { current: number; max: number };
  storageUsage?: { usedBytes: number; maxBytes: number };
}

/**
 * Check if the user can upload files based on record count and storage limits.
 * Call this from client components before initiating file uploads to Supabase Storage.
 */
export async function checkUploadLimits(input: {
  fileSizeBytes: number;
  recordCount: number;
  type?: 'document' | 'imaging';
  profileId?: string;
}): Promise<UploadLimitCheckResult> {
  const supabase = await createServerClient();

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return { canUpload: false, reason: 'You must be logged in.' };
  }

  // Check profile restriction if profileId provided
  if (input.profileId) {
    const restriction = await checkProfileRestriction(authUser.id, input.profileId);
    if (restriction.restricted) {
      return { canUpload: false, reason: 'This profile is read-only due to plan limits. Upgrade to continue.' };
    }
  }

  // Check type-specific record limit
  const checkFn = input.type === 'imaging' ? checkImagingLimit : checkDocumentLimit;
  const recordCheck = await checkFn(authUser.id);
  if (recordCheck.current + input.recordCount > recordCheck.max) {
    const typeLabel = input.type === 'imaging' ? 'Imaging study' : 'Document';
    return {
      canUpload: false,
      reason: `${typeLabel} limit reached (${recordCheck.current}/${recordCheck.max}). Upgrade your plan to add more.`,
      recordUsage: { current: recordCheck.current, max: recordCheck.max },
    };
  }

  // Check storage limit
  const storageCheck = await checkStorageLimit(authUser.id, input.fileSizeBytes);
  if (!storageCheck.allowed) {
    return {
      canUpload: false,
      reason: `Storage limit reached. Upgrade your plan for more storage.`,
      storageUsage: { usedBytes: storageCheck.usedBytes, maxBytes: storageCheck.maxBytes },
    };
  }

  return {
    canUpload: true,
    recordUsage: { current: recordCheck.current, max: recordCheck.max },
    storageUsage: { usedBytes: storageCheck.usedBytes, maxBytes: storageCheck.maxBytes },
  };
}
