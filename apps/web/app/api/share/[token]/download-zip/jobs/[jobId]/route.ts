import { NextRequest, NextResponse } from "next/server";
import {
  authenticateShareOrThrow,
  getShareExportJob,
  ShareAccessError,
} from "@/lib/shares/share-zip-export-jobs";

/**
 * Poll ZIP export job status/progress.
 */
export async function GET(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{ token: string; jobId: string }>;
  }
) {
  const { token, jobId } = await params;

  try {
    const { supabase, share } = await authenticateShareOrThrow(token, request);
    const job = await getShareExportJob(supabase, share.id, jobId);

    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    return NextResponse.json({
      id: job.id,
      status: job.status,
      progressPercent: job.progress_percent,
      error: job.error,
      filename: job.filename,
      isExpired: new Date(job.expires_at).getTime() < Date.now(),
      downloadReady:
        job.status === "completed" &&
        Boolean(job.file_path) &&
        new Date(job.expires_at).getTime() >= Date.now(),
    });
  } catch (error) {
    if (error instanceof ShareAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("[ShareExport] Failed to fetch job status:", error);
    return NextResponse.json({ error: "Failed to fetch job status" }, { status: 500 });
  }
}
