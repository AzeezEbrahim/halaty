/**
 * Thin wrapper around tus-js-client targeting Supabase Storage's
 * resumable endpoint at /storage/v1/upload/resumable.
 *
 * Why TUS:
 *   - Resumable: a network drop at byte 99M doesn't restart from 0; the
 *     server tracks per-upload offset and the client patches more bytes
 *     starting from there.
 *   - Chunked: lets us split one file into many parallel HTTPS streams,
 *     saturating the user's upload bandwidth (single TCP wastes 30-50% of
 *     the pipe).
 *
 * Why not @supabase/supabase-js's `upload()`:
 *   - It does NOT expose `parallelUploads` (the per-file chunk parallelism
 *     setting) — we'd be limited to one chunk at a time, which defeats the
 *     point of switching to TUS.
 */

import * as tus from "tus-js-client";

import { createBrowserClient } from "@workspace/supabase/client";

// 6 MB matches Supabase Storage's recommended chunk size for resumable uploads.
// Note: we intentionally do NOT set tus-js-client's `parallelUploads` here —
// it requires the TUS Concatenation extension, which Supabase Storage does
// NOT implement. With parallelUploads enabled, chunks reach 100% but the
// final concat step never fires, leaving the upload stuck "Uploading 100%".
// Per-file parallelism is sacrificed; the queue still runs MAX_CONCURRENT
// files at once, which gives most of the throughput win.
const CHUNK_SIZE = 6 * 1024 * 1024;
const RETRY_DELAYS = [0, 3000, 5000, 10000, 20000];

export interface StartUploadOptions {
  bucket: string;
  /** Object path inside the bucket. Should start with `${authId}/` for RLS. */
  path: string;
  file: File;
  /** Reuse an existing upload URL to resume after a refresh. */
  resumeUrl?: string;
  onProgress?: (uploadedBytes: number, totalBytes: number) => void;
  onSuccess?: (uploadUrl: string) => void;
  onError?: (error: Error) => void;
}

export interface RunningUpload {
  /** Pause the upload (TUS state stays on server, can resume later). */
  abort: () => Promise<void>;
  /** Force resume after a manual pause. */
  start: () => void;
  /** Current TUS server URL — capture this before the page unloads to resume later. */
  url(): string | undefined;
}

/**
 * Start (or resume) a TUS upload to Supabase Storage. Returns handles for
 * pause/resume/abort. The token used to authorize the upload is read once
 * from the active Supabase session.
 */
export async function startTusUpload(
  opts: StartUploadOptions,
): Promise<RunningUpload> {
  const supabase = createBrowserClient();
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error("Not signed in — cannot start upload");
  }

  // Supabase recommends the direct storage hostname for resumable uploads —
  // bypasses the API gateway, materially faster on large files. Convert
  //   https://<ref>.supabase.co            → https://<ref>.storage.supabase.co
  //   http://127.0.0.1:54321 (local)       → unchanged (no direct host locally)
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set");
  }
  const storageHost = supabaseUrl.replace(
    /^(https?:\/\/[^.]+)\.supabase\.co/,
    "$1.storage.supabase.co",
  );
  const endpoint = `${storageHost}/storage/v1/upload/resumable`;

  // tus-js-client uses the upload "fingerprint" + URL storage to dedupe
  // resumes. We pass the saved URL via `uploadUrl` if we have one — that
  // skips the POST /upload/resumable creation step.
  const upload = new tus.Upload(opts.file, {
    endpoint,
    uploadUrl: opts.resumeUrl,
    chunkSize: CHUNK_SIZE,
    retryDelays: RETRY_DELAYS,
    removeFingerprintOnSuccess: true,
    uploadDataDuringCreation: true,
    headers: {
      authorization: `Bearer ${accessToken}`,
      "x-upsert": "true",
    },
    metadata: {
      bucketName: opts.bucket,
      objectName: opts.path,
      contentType: opts.file.type || "application/octet-stream",
      cacheControl: "3600",
    },
    onProgress(uploaded, total) {
      opts.onProgress?.(uploaded, total);
    },
    onError(err) {
      opts.onError?.(err instanceof Error ? err : new Error(String(err)));
    },
    onSuccess() {
      opts.onSuccess?.(upload.url ?? "");
    },
  });

  // Per Supabase docs: check the tus-js-client fingerprint store for a prior
  // upload of the same file before starting fresh. This complements our own
  // IDB-stored `resumeUrl` for the case where IDB was cleared but the
  // browser-local fingerprint still points to a partial upload.
  const previous = await upload.findPreviousUploads();
  if (previous.length > 0 && previous[0]) {
    upload.resumeFromPreviousUpload(previous[0]);
  }
  upload.start();

  return {
    abort: async () => {
      // Don't terminate the server-side upload — we want to resume later.
      await upload.abort(false);
    },
    start: () => upload.start(),
    url: () => upload.url ?? opts.resumeUrl,
  };
}
