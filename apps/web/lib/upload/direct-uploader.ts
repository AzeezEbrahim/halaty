/**
 * Direct (non-resumable) PUT upload to Supabase Storage. Used by the
 * upload queue for files small enough that TUS's 3-roundtrip overhead
 * (POST create → PATCH data → HEAD finalize) outweighs the benefit of
 * resumability. For small DICOM files this is ~5× faster than TUS.
 *
 * Mirrors `RunningUpload` from `tus-uploader.ts` so the queue can swap
 * between the two without conditional handle-shape logic.
 */

import { createBrowserClient } from "@workspace/supabase/client";

import type { RunningUpload, StartUploadOptions } from "./tus-uploader";

/**
 * Start a direct PUT upload to Supabase Storage. Uses XHR (not fetch)
 * because XHR exposes upload progress events, which fetch still doesn't
 * in any browser as of 2026.
 */
export async function startDirectUpload(
  opts: StartUploadOptions,
): Promise<RunningUpload> {
  const supabase = createBrowserClient();
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error("Not signed in — cannot start upload");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set");
  }

  // The standard storage REST endpoint. POST creates, PUT replaces; we
  // POST with `x-upsert: true` to match TUS behavior (overwrite if a
  // path collision happens — RLS already scopes paths to the auth user).
  const endpoint = `${supabaseUrl}/storage/v1/object/${opts.bucket}/${opts.path}`;

  const xhr = new XMLHttpRequest();
  let aborted = false;

  const promise = new Promise<void>((resolve, reject) => {
    xhr.open("POST", endpoint, true);
    xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    xhr.setRequestHeader("x-upsert", "true");
    xhr.setRequestHeader("cache-control", "max-age=3600");
    if (opts.file.type) {
      xhr.setRequestHeader("Content-Type", opts.file.type);
    }

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) {
        opts.onProgress?.(e.loaded, e.total);
      }
    });

    xhr.addEventListener("load", () => {
      if (aborted) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        // Final progress tick at 100% so the queue's progress state
        // settles cleanly before we report success.
        opts.onProgress?.(opts.file.size, opts.file.size);
        opts.onSuccess?.(""); // direct upload has no resumable URL
        resolve();
      } else {
        const errMsg = xhr.responseText || `HTTP ${xhr.status}`;
        const err = new Error(`Direct upload failed: ${errMsg.slice(0, 200)}`);
        opts.onError?.(err);
        reject(err);
      }
    });

    xhr.addEventListener("error", () => {
      if (aborted) return;
      const err = new Error("Direct upload network error");
      opts.onError?.(err);
      reject(err);
    });

    xhr.addEventListener("abort", () => {
      // Aborts are expected (user cancelled) — no error reported. The
      // queue's cancel path already updates the job state and resolves
      // the caller's promise as "cancelled".
      resolve();
    });

    xhr.send(opts.file);
  });

  // Swallow promise rejections — `onError` already fired and the queue
  // listens to that. Throwing here would create an unhandled rejection.
  promise.catch(() => {});

  return {
    abort: async () => {
      aborted = true;
      try {
        xhr.abort();
      } catch {
        // already finished
      }
    },
    // Direct upload is one-shot — there's no resume after pause.
    // Calling start() on a paused direct upload is a no-op; the queue
    // never invokes this for direct-mode jobs.
    start: () => {
      /* no-op for direct uploads */
    },
    url: () => undefined,
  };
}
