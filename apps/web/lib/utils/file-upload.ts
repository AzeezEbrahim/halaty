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
 */
export async function uploadFile(
  file: File,
  bucket: string,
  path: string,
  onProgress?: (progress: UploadProgress) => void
): Promise<UploadResult> {
  const supabase = createBrowserClient();

  try {
    // For progress tracking, we use XMLHttpRequest
    if (onProgress) {
      return new Promise((resolve) => {
        const xhr = new XMLHttpRequest();

        xhr.upload.addEventListener("progress", (event) => {
          if (event.lengthComputable) {
            onProgress({
              loaded: event.loaded,
              total: event.total,
              percent: Math.round((event.loaded / event.total) * 100),
            });
          }
        });

        xhr.addEventListener("load", async () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            // Get the public URL
            const { data: urlData } = supabase.storage
              .from(bucket)
              .getPublicUrl(path);

            resolve({
              success: true,
              url: urlData.publicUrl,
              path,
            });
          } else {
            resolve({
              success: false,
              error: `Upload failed with status ${xhr.status}`,
            });
          }
        });

        xhr.addEventListener("error", () => {
          resolve({
            success: false,
            error: "Network error during upload",
          });
        });

        // Get the upload URL from Supabase
        supabase.storage
          .from(bucket)
          .upload(path, file, { upsert: true })
          .then(({ data, error }) => {
            if (error) {
              resolve({ success: false, error: error.message });
            } else {
              const { data: urlData } = supabase.storage
                .from(bucket)
                .getPublicUrl(path);
              resolve({
                success: true,
                url: urlData.publicUrl,
                path: data.path,
              });
            }
          });
      });
    }

    // Simple upload without progress
    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(path, file, { upsert: true });

    if (error) {
      return { success: false, error: error.message };
    }

    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(path);

    return {
      success: true,
      url: urlData.publicUrl,
      path: data.path,
    };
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
