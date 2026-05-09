/**
 * IndexedDB persistence for the upload queue. We persist enough state to
 * tell the user "you had an upload in flight" after a refresh, but not
 * the file bytes — a refreshed tab cannot rehydrate the original `File`
 * handle anyway (the upload dialog that produced it is gone), and writing
 * the full Blob to IDB on every progress tick was freezing the page on
 * large files.
 *
 * What gets stored per job (metadata only — NO Blob):
 *   - id, bucket, path, fileName, fileSize, status, uploaded, progress
 *   - tusUrl (so tus-js-client could in theory resume from the server's
 *     last offset, if the user re-picks the same file)
 *   - groupId / label / expected counts (so the toast can rebuild the row)
 *   - metadata (caller-provided JSON, opaque to us)
 *
 * `file` is intentionally dropped before storage. On hydrate we tag the
 * job `interrupted: true` and the toast renders it as "please re-upload"
 * — same UX as before, without the IDB write storm.
 */

import { openDB, type IDBPDatabase } from "idb";

import type { UploadJob } from "./types";

const DB_NAME = "halaty-uploads";
const STORE_NAME = "queue";
// Bumped from 1 → 2 to drop any rows from the previous schema that still
// carry full Blobs in storage. The upgrade callback wipes the old store.
const DB_VERSION = 2;

type StoredJob = Omit<UploadJob, "metadata" | "file"> & {
  metadata: string; // JSON-serialized — IDB doesn't auto-clone arbitrary JS
};

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDB(): Promise<IDBPDatabase> {
  if (typeof window === "undefined") {
    throw new Error("upload persistence requires a browser environment");
  }
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (db.objectStoreNames.contains(STORE_NAME)) {
          // Old rows could carry a multi-hundred-MB `file` blob. Wiping is
          // safe — those uploads were already unrecoverable from a fresh
          // page load (no live `RUNNING` handle, no active dialog).
          if (oldVersion < 2) {
            db.deleteObjectStore(STORE_NAME);
          }
        }
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      },
    });
  }
  return dbPromise;
}

function toStored(job: UploadJob): StoredJob {
  // Strip the File handle. It cannot be persisted across refreshes anyway
  // (the dialog's onComplete callback dies with the React tree), and IDB
  // structured-cloning a large Blob on every progress tick was the main
  // source of the upload-time main-thread freeze.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { file: _file, ...rest } = job;
  return { ...rest, metadata: JSON.stringify(job.metadata ?? {}) };
}

function fromStored(stored: StoredJob): UploadJob {
  let metadata: Record<string, unknown> = {};
  try {
    metadata = JSON.parse(stored.metadata) as Record<string, unknown>;
  } catch {
    // ignore malformed metadata; job is still useful for resuming
  }
  // Restored jobs have no `file` — the queue's hydrate() tags them
  // `interrupted: true` and the toast presents them as "please re-upload".
  // We use a placeholder Blob to satisfy the type; nothing reads it.
  return {
    ...stored,
    file: new File([], stored.fileName, { type: "application/octet-stream" }),
    metadata,
  };
}

export async function persistJob(job: UploadJob): Promise<void> {
  const db = await getDB();
  await db.put(STORE_NAME, toStored(job));
}

export async function loadAllJobs(): Promise<UploadJob[]> {
  const db = await getDB();
  const all = (await db.getAll(STORE_NAME)) as StoredJob[];
  return all.map(fromStored);
}

export async function deleteJob(id: string): Promise<void> {
  const db = await getDB();
  await db.delete(STORE_NAME, id);
}

export async function clearAll(): Promise<void> {
  const db = await getDB();
  await db.clear(STORE_NAME);
}
