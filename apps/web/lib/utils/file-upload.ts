import { createBrowserClient } from "@workspace/supabase/client";

import { useUploadQueue } from "@/lib/stores/upload-queue";

export type UploadProgress = {
  loaded: number;
  total: number;
  percent: number;
};

export type UploadResult = {
  success: boolean;
  url?: string;
  path?: string;
  error?: string;
};

/**
 * Upload a file to Supabase Storage. Routes through the in-app upload queue
 * which gives us:
 *   - TUS resumable upload (recovers from network drops without restart)
 *   - 4 parallel chunks per file (saturates the user's upload bandwidth)
 *   - Up to 3 files uploading concurrently
 *   - Progress toast that survives page navigation
 *   - Resume on next visit if user closed the tab mid-upload
 *
 * The returned promise resolves when the file is fully uploaded (or rejects
 * if it failed). Existing callers (e.g. imaging-upload-dialog) can keep
 * `await uploadFile(...)` patterns unchanged — the queue takes care of
 * background-ness and parallelism transparently.
 *
 * `onProgress` is intentionally ignored — the global UploadToast widget
 * shows real-time progress instead. Pass null/undefined.
 *
 * @param file - The file to upload
 * @param bucket - The storage bucket name
 * @param path - The path within the bucket (must start with `${authId}/` for RLS)
 * @param _onProgress - Deprecated, see UploadToast for progress UX
 * @param _contentType - Detected from file.type; override no longer needed (queue uses TUS metadata)
 */
export async function uploadFile(
  file: File,
  bucket: string,
  path: string,
  _onProgress?: (progress: UploadProgress) => void,
  _contentType?: string,
  options?: {
    groupId?: string;
    groupLabel?: string;
    groupExpectedFiles?: number;
    groupExpectedBytes?: number;
  }
): Promise<UploadResult> {
  return new Promise<UploadResult>((resolve) => {
    try {
      const jobId = useUploadQueue.getState().add({
        bucket,
        path,
        file,
        groupId: options?.groupId,
        groupLabel: options?.groupLabel,
        groupExpectedFiles: options?.groupExpectedFiles,
        groupExpectedBytes: options?.groupExpectedBytes,
        onComplete: ({ path: uploadedPath }) => {
          resolve({ success: true, path: uploadedPath });
        },
        onProgress: _onProgress
          ? (uploaded, total) => {
              _onProgress({
                loaded: uploaded,
                total,
                percent: total > 0 ? Math.round((uploaded / total) * 100) : 0,
              });
            }
          : undefined,
      });
      // Subscribe by job ID (not path) so two enqueues of the same path
      // don't cross-resolve each other. Only watch for `failed` here —
      // success is handled by `onComplete` above; the queue auto-removes
      // the job after a short linger, so a missing-after-completed read
      // is also a clean signal to stop listening.
      const unsubscribe = useUploadQueue.subscribe((state, prev) => {
        const job = state.jobs.find((j) => j.id === jobId);
        const wasJob = prev.jobs.find((j) => j.id === jobId);
        if (job?.status === "failed" && wasJob?.status !== "failed") {
          unsubscribe();
          resolve({ success: false, error: job.error });
          return;
        }
        // Job removed from queue:
        //   - was completed → success path already resolved via onComplete
        //   - was anything else (cancelled by user) → resolve as cancelled so
        //     the dialog's await loop can break and stop enqueuing more files.
        if (!job && wasJob) {
          unsubscribe();
          if (wasJob.status !== "completed" && wasJob.status !== "failed") {
            resolve({ success: false, error: "cancelled" });
          }
        }
      });
    } catch (err) {
      resolve({
        success: false,
        error: err instanceof Error ? err.message : "Unknown error during upload",
      });
    }
  });
}

/**
 * Direct (non-queued) upload to Supabase Storage. Use this when the upload
 * queue is overkill (small avatars, server-side uploads, scripted bulk loads)
 * or when the calling code MUST run synchronously inline.
 */
export async function uploadFileDirect(
  file: File,
  bucket: string,
  path: string,
  contentType?: string
): Promise<UploadResult> {
  const supabase = createBrowserClient();
  const finalContentType = contentType || file.type || "application/octet-stream";
  try {
    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(path, file, { upsert: true, contentType: finalContentType });
    if (error) return { success: false, error: error.message };
    return { success: true, path: data.path };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unknown error during upload",
    };
  }
}

/**
 * Get a signed URL for a private file
 */
export async function getSignedUrl(
  bucket: string,
  path: string,
  expiresIn: number = 3600
): Promise<{ url?: string; error?: string }> {
  const supabase = createBrowserClient();

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, expiresIn);

  if (error) {
    return { error: error.message };
  }

  return { url: data.signedUrl };
}

/**
 * Delete a file from Supabase Storage
 */
export async function deleteFile(
  bucket: string,
  path: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = createBrowserClient();

  const { error } = await supabase.storage.from(bucket).remove([path]);

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

/**
 * Validate file before upload
 */
export function validateFile(
  file: File,
  options: {
    maxSize?: number; // in bytes
    allowedTypes?: string[];
  }
): { valid: boolean; error?: string } {
  const { maxSize, allowedTypes } = options;

  if (maxSize && file.size > maxSize) {
    const maxSizeMB = Math.round(maxSize / (1024 * 1024));
    return {
      valid: false,
      error: `File size exceeds ${maxSizeMB}MB limit`,
    };
  }

  if (allowedTypes && allowedTypes.length > 0) {
    const fileType = file.type.toLowerCase();
    const fileExtension = file.name.split(".").pop()?.toLowerCase();

    const isAllowed = allowedTypes.some(
      (type) =>
        type.toLowerCase() === fileType ||
        type.toLowerCase() === `.${fileExtension}` ||
        type.toLowerCase() === fileExtension
    );

    if (!isAllowed) {
      return {
        valid: false,
        error: `File type not allowed. Allowed types: ${allowedTypes.join(", ")}`,
      };
    }
  }

  return { valid: true };
}

/**
 * Generate a unique file path for storage
 * Path format: {authUserId}/{profileId}/{prefix?}/{timestamp}-{filename}
 * The authUserId must be first to satisfy RLS policies that check (storage.foldername(name))[1] = auth.uid()
 */
export function generateFilePath(
  authUserId: string,
  profileId: string,
  fileName: string,
  prefix?: string
): string {
  const timestamp = Date.now();
  const sanitizedName = fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
  const parts = [authUserId, profileId];

  if (prefix) {
    parts.push(prefix);
  }

  parts.push(`${timestamp}-${sanitizedName}`);

  return parts.join("/");
}
