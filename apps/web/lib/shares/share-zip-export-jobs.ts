import archiver from "archiver";
import bcrypt from "bcryptjs";
import { PassThrough } from "stream";
import { createAdminClient } from "@workspace/supabase/server";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import {
  checkCaseStudyShareEligibility,
  revokeShareById,
} from "@/lib/queries/share-eligibility";

type AdminSupabaseClient = Awaited<ReturnType<typeof createAdminClient>>;

export type ShareExportJobStatus = "pending" | "processing" | "completed" | "failed";

export interface ShareExportJob {
  id: string;
  status: ShareExportJobStatus;
  progress_percent: number;
  filename: string | null;
  file_path: string | null;
  file_size_bytes: number | null;
  error: string | null;
  started_at: string | null;
  completed_at: string | null;
  expires_at: string;
  created_at: string;
}

export interface AuthenticatedShare {
  id: string;
  caseStudyId: string;
  shortCode: string | null;
}

export class ShareAccessError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "ShareAccessError";
  }
}

function sanitizeFilename(value: string): string {
  return value.replace(/[/\\?%*:|"<>]/g, "_");
}

function resolvePasswordFromRequest(request: Request): string | null {
  const url = new URL(request.url);
  return request.headers.get("X-Share-Password") || url.searchParams.get("password");
}

export async function authenticateShareOrThrow(
  token: string,
  request: Request,
  supabase?: AdminSupabaseClient
): Promise<{ supabase: AdminSupabaseClient; share: AuthenticatedShare }> {
  const client = supabase ?? (await createAdminClient());

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const shareQuery = await (client as any)
    .from("shares")
    .select("id, status, requires_password, password_hash, expires_at, short_code, case_study_id")
    .eq("share_token", token)
    .single();

  let share = shareQuery.data;

  if (shareQuery.error || !share) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: shareByCode, error: codeError } = await (client as any)
      .from("shares")
      .select("id, status, requires_password, password_hash, expires_at, short_code, case_study_id")
      .eq("short_code", token.toLowerCase())
      .single();

    if (codeError || !shareByCode) {
      throw new ShareAccessError("Share not found", 404);
    }

    share = shareByCode;
  }

  if (share.status === "revoked") {
    throw new ShareAccessError("Share revoked", 410);
  }

  const now = new Date();
  if (share.expires_at && new Date(share.expires_at) < now) {
    throw new ShareAccessError("Share expired", 410);
  }

  // Over-limit case-study gate. Same defense-in-depth as the other share
  // routes — covers /download-zip/jobs/* via this chokepoint.
  {
    const eligibility = await checkCaseStudyShareEligibility(share.case_study_id);
    if (!eligibility.eligible) {
      await revokeShareById(share.id);
      throw new ShareAccessError("This share is no longer available", 410);
    }
  }

  if (share.requires_password) {
    // Rate-limit password attempts (10 / 15 min per share) — this endpoint
    // family otherwise let the share password be brute-forced unthrottled.
    const { allowed } = await checkRateLimitAsync(`share-pw:${share.id}`, { max: 10, windowSec: 900 });
    if (!allowed) {
      throw new ShareAccessError("Too many attempts. Try again later.", 429);
    }

    const password = resolvePasswordFromRequest(request);
    if (!password || !share.password_hash) {
      throw new ShareAccessError("Password required", 401);
    }

    const isValid = await bcrypt.compare(password, share.password_hash);
    if (!isValid) {
      throw new ShareAccessError("Invalid password", 401);
    }
  }

  // Lazy share deactivation: check if owner is over share limit and grace period expired
  if (share.status === "active") {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: caseStudyOwner } = await (client as any)
      .from("case_studies")
      .select("created_by_user_id")
      .eq("id", share.case_study_id)
      .single();

    if (caseStudyOwner?.created_by_user_id) {
      const ownerId = caseStudyOwner.created_by_user_id;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const [subResult, caseStudyIdsResult] = await Promise.all([
        (client as any)
          .from("subscriptions")
          .select("max_shares, downgraded_at")
          .eq("user_id", ownerId)
          .single(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (client as any)
          .from("case_studies")
          .select("id")
          .eq("created_by_user_id", ownerId),
      ]);

      const subscription = subResult.data;
      const ownerCaseStudyIds = (caseStudyIdsResult.data ?? []).map((cs: { id: string }) => cs.id);

      if (subscription && ownerCaseStudyIds.length > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { count: activeShareCount } = await (client as any)
          .from("shares")
          .select("*", { count: "exact", head: true })
          .in("case_study_id", ownerCaseStudyIds)
          .eq("status", "active");

        const isOverShareLimit = (activeShareCount ?? 0) > subscription.max_shares;

        if (isOverShareLimit && subscription.downgraded_at) {
          const gracePeriodEnd = new Date(subscription.downgraded_at);
          gracePeriodEnd.setDate(gracePeriodEnd.getDate() + 30);

          if (now >= gracePeriodEnd) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (client as any)
              .from("shares")
              .update({ status: "revoked", updated_at: now.toISOString() })
              .eq("id", share.id);

            throw new ShareAccessError("This share has expired", 410);
          }
        }
      }
    }
  }

  return {
    supabase: client,
    share: {
      id: share.id as string,
      caseStudyId: share.case_study_id as string,
      shortCode: (share.short_code as string | null) ?? null,
    },
  };
}

export async function createShareExportJob(
  supabase: AdminSupabaseClient,
  shareId: string
): Promise<ShareExportJob> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from("share_export_jobs")
    .insert({
      share_id: shareId,
      status: "pending",
      progress_percent: 0,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to create export job");
  }

  return data as ShareExportJob;
}

export async function getShareExportJob(
  supabase: AdminSupabaseClient,
  shareId: string,
  jobId: string
): Promise<ShareExportJob | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from("share_export_jobs")
    .select("*")
    .eq("id", jobId)
    .eq("share_id", shareId)
    .single();

  if (error || !data) {
    return null;
  }

  return data as ShareExportJob;
}

async function updateShareExportJob(
  supabase: AdminSupabaseClient,
  jobId: string,
  patch: Record<string, unknown>
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from("share_export_jobs")
    .update(patch)
    .eq("id", jobId);

  if (error) {
    throw new Error(error.message);
  }
}

interface RunShareZipExportJobOptions {
  supabase: AdminSupabaseClient;
  jobId: string;
  shareId: string;
  caseStudyId: string;
  shortCode: string;
}

export async function runShareZipExportJob({
  supabase,
  jobId,
  shareId,
  caseStudyId,
  shortCode,
}: RunShareZipExportJobOptions): Promise<void> {
  try {
    await updateShareExportJob(supabase, jobId, {
      status: "processing",
      progress_percent: 5,
      started_at: new Date().toISOString(),
      completed_at: null,
      error: null,
      file_path: null,
      file_size_bytes: null,
      filename: null,
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: caseStudyRow } = await (supabase as any)
      .from("case_studies")
      .select(`
        voice_note:voice_notes(
          file_path,
          mime_type
        )
      `)
      .eq("id", caseStudyId)
      .single();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: items } = await (supabase as any)
      .from("case_study_items")
      .select(`
        document:documents(
          id,
          title,
          file_path,
          file_format
        ),
        imaging_study:imaging_studies(
          id,
          title,
          folder_path
        )
      `)
      .eq("case_study_id", caseStudyId);

    const documents: Array<{ title: string; filePath: string; fileFormat: string }> = [];
    const imagingStudyIds = new Set<string>();
    const imagingStudies: Array<{ id: string; title: string; folderPath: string }> = [];

    for (const item of items || []) {
      if (item.document) {
        documents.push({
          title: item.document.title,
          filePath: item.document.file_path,
          fileFormat: item.document.file_format,
        });
      }

      if (item.imaging_study && !imagingStudyIds.has(item.imaging_study.id)) {
        imagingStudyIds.add(item.imaging_study.id);
        imagingStudies.push({
          id: item.imaging_study.id,
          title: item.imaging_study.title,
          folderPath: item.imaging_study.folder_path,
        });
      }
    }

    await updateShareExportJob(supabase, jobId, { progress_percent: 15 });

    const imagingInstancesByStudy = new Map<
      string,
      Array<{ file_path: string; sop_instance_uid: string }>
    >();

    for (const study of imagingStudies) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: instances } = await (supabase as any)
        .from("imaging_instances")
        .select(`
          file_path,
          sop_instance_uid,
          series:imaging_series!inner(
            study_id
          )
        `)
        .eq("series.study_id", study.id);

      imagingInstancesByStudy.set(study.id, instances || []);
    }

    const totalImagingFiles = Array.from(imagingInstancesByStudy.values()).reduce(
      (sum, instances) => sum + instances.length,
      0
    );

    const hasVoiceNote = Boolean(caseStudyRow?.voice_note?.file_path);
    const totalFiles = Math.max(
      1,
      documents.length + totalImagingFiles + (hasVoiceNote ? 1 : 0)
    );

    let processedFiles = 0;
    let lastProgress = 15;

    const updateProgressByFiles = async () => {
      processedFiles += 1;
      const next = Math.min(94, Math.round(15 + (processedFiles / totalFiles) * 79));
      if (next > lastProgress) {
        lastProgress = next;
        await updateShareExportJob(supabase, jobId, { progress_percent: next });
      }
    };

    const archive = archiver("zip", { zlib: { level: 5 } });
    const passThrough = new PassThrough();
    archive.pipe(passThrough);

    const chunks: Buffer[] = [];
    passThrough.on("data", (chunk: Buffer) => chunks.push(chunk));

    const bufferReady = new Promise<Buffer>((resolve, reject) => {
      passThrough.on("end", () => resolve(Buffer.concat(chunks)));
      passThrough.on("error", reject);
      archive.on("error", reject);
    });

    for (const doc of documents) {
      try {
        const { data: fileData } = await supabase.storage
          .from("documents")
          .download(doc.filePath);

        if (fileData) {
          const arrayBuffer = await fileData.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const safeName = sanitizeFilename(doc.title || "document");
          archive.append(buffer, {
            name: `documents/${safeName}.${doc.fileFormat}`,
          });
        }
      } catch (error) {
        console.error(`[ShareExport] Failed to add document to ZIP (${doc.title}):`, error);
      } finally {
        await updateProgressByFiles();
      }
    }

    for (const study of imagingStudies) {
      const safeStudyName = sanitizeFilename(study.title || "imaging-study");
      const instances = imagingInstancesByStudy.get(study.id) || [];

      for (const instance of instances) {
        try {
          const { data: fileData } = await supabase.storage
            .from("imaging")
            .download(instance.file_path);

          if (fileData) {
            const arrayBuffer = await fileData.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);
            archive.append(buffer, {
              name: `imaging/${safeStudyName}/${instance.sop_instance_uid}.dcm`,
            });
          }
        } catch (error) {
          console.error("[ShareExport] Failed to add DICOM instance to ZIP:", error);
        } finally {
          await updateProgressByFiles();
        }
      }
    }

    if (caseStudyRow?.voice_note?.file_path) {
      try {
        const { data: voiceData } = await supabase.storage
          .from("voice-notes")
          .download(caseStudyRow.voice_note.file_path);

        if (voiceData) {
          const arrayBuffer = await voiceData.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const mimeType = caseStudyRow.voice_note.mime_type || "audio/webm";
          const VOICE_EXT_MAP: Record<string, string> = {
            "audio/webm": "webm", "audio/mp4": "mp4", "audio/mpeg": "mp3",
            "audio/ogg": "ogg", "audio/wav": "wav", "audio/x-m4a": "m4a", "audio/aac": "aac",
          };
          const ext = VOICE_EXT_MAP[mimeType.split(";")[0]?.trim()] || "webm";
          archive.append(buffer, { name: `voice-note.${ext}` });
        }
      } catch (error) {
        console.error("[ShareExport] Failed to add voice note to ZIP:", error);
      } finally {
        await updateProgressByFiles();
      }
    }

    await updateShareExportJob(supabase, jobId, { progress_percent: 96 });

    archive.finalize();
    const zipBuffer = await bufferReady;

    await updateShareExportJob(supabase, jobId, { progress_percent: 98 });

    const filename = `medical-report-${sanitizeFilename(shortCode || shareId.slice(0, 8))}.zip`;
    const filePath = `${shareId}/${jobId}/${filename}`;

    const { error: uploadError } = await supabase.storage
      .from("share-exports")
      .upload(filePath, zipBuffer, {
        contentType: "application/zip",
        upsert: true,
      });

    if (uploadError) {
      throw new Error(uploadError.message);
    }

    await updateShareExportJob(supabase, jobId, {
      status: "completed",
      progress_percent: 100,
      completed_at: new Date().toISOString(),
      filename,
      file_path: filePath,
      file_size_bytes: zipBuffer.length,
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    });
  } catch (error) {
    console.error("[ShareExport] ZIP job failed:", error);

    try {
      await updateShareExportJob(supabase, jobId, {
        status: "failed",
        progress_percent: 100,
        completed_at: new Date().toISOString(),
        error: error instanceof Error ? error.message : "ZIP export failed",
      });
    } catch (updateError) {
      console.error("[ShareExport] Failed to mark job as failed:", updateError);
    }
  }
}
