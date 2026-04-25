/**
 * IndexedDB persistence for the upload queue. We persist enough state that
 * a page refresh (or accidental navigation) can resume in-flight uploads.
 *
 * What gets stored per job:
 *   - id, bucket, path, fileName, fileSize, status, uploaded, progress
 *   - file (the actual Blob — structured-cloneable, doesn't go through JSON)
 *   - tusUrl (so tus-js-client can resume from the server's last offset)
 *   - metadata (caller-provided, opaque to us)
 *
 * onComplete callbacks are NOT persisted (they're functions). After
 * hydration we don't auto-fire onComplete; the caller is expected to know
 * what to do with already-completed jobs (or not have any — completed jobs
 * are removed from IDB immediately).
 */

import { openDB, type IDBPDatabase } from "idb";

import type { UploadJob } from "./types";

const DB_NAME = "halaty-uploads";
const STORE_NAME = "queue";
const DB_VERSION = 1;

type StoredJob = Omit<UploadJob, "metadata"> & {
  metadata: string; // JSON-serialized — IDB doesn't auto-clone arbitrary JS
};

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDB(): Promise<IDBPDatabase> {
  if (typeof window === "undefined") {
    throw new Error("upload persistence requires a browser environment");
  }
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      },
    });
  }
  return dbPromise;
}

function toStored(job: UploadJob): StoredJob {
  return { ...job, metadata: JSON.stringify(job.metadata ?? {}) };
}

function fromStored(stored: StoredJob): UploadJob {
  let metadata: Record<string, unknown> = {};
  try {
    metadata = JSON.parse(stored.metadata) as Record<string, unknown>;
  } catch {
    // ignore malformed metadata; job is still useful for resuming
  }
  return { ...stored, metadata };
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
