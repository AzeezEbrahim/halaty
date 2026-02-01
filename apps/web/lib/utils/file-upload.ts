import { createBrowserClient } from "@workspace/supabase/client";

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
 * Upload a file to Supabase Storage with progress tracking
 * @param file - The file to upload
 * @param bucket - The storage bucket name
 * @param path - The path within the bucket
 * @param onProgress - Optional progress callback
 * @param contentType - Optional content type override (useful for DICOM files)
 */
export async function uploadFile(
  file: File,
  bucket: string,
  path: string,
  onProgress?: (progress: UploadProgress) => void,
  contentType?: string
): Promise<UploadResult> {
  const supabase = createBrowserClient();

  // Determine content type - use override, file type, or default to octet-stream
  const finalContentType = contentType || file.type || 'application/octet-stream';

  console.log('[uploadFile] Starting upload:', {
    fileName: file.name,
    bucket,
    path,
    fileType: file.type,
    finalContentType,
    size: file.size
  });

  try {
    // Simple upload (progress tracking removed for reliability)
    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(path, file, {
        upsert: true,
        contentType: finalContentType,
      });

    if (error) {
      console.error('[uploadFile] Upload error:', error);
      return { success: false, error: error.message };
    }

    console.log('[uploadFile] Upload successful:', data);

    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(path);

    return {
      success: true,
      url: urlData.publicUrl,
      path: data.path,
    };
  } catch (err) {
    console.error('[uploadFile] Exception:', err);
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
