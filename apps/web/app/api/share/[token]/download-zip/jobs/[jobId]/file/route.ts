import { NextRequest, NextResponse } from "next/server";
import {
  authenticateShareOrThrow,
  getShareExportJob,
  ShareAccessError,
} from "@/lib/shares/share-zip-export-jobs";

/**
 * Download the generated ZIP file for a completed job.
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

    if (job.status !== "completed" || !job.file_path) {
      return NextResponse.json({ error: "ZIP is not ready yet" }, { status: 409 });
    }

    if (new Date(job.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: "ZIP export expired. Please generate a new one." },
        { status: 410 }
      );
    }

    const { data: fileData, error: downloadError } = await supabase.storage
      .from("share-exports")
      .download(job.file_path);

    if (downloadError || !fileData) {
      console.error("[ShareExport] Failed to download ZIP from storage:", downloadError);
      return NextResponse.json({ error: "ZIP file unavailable" }, { status: 500 });
    }

    const arrayBuffer = await fileData.arrayBuffer();
    const rawFilename = job.filename || `medical-report-${share.id.slice(0, 8)}.zip`;
    // Sanitize filename: only allow safe chars to prevent header injection
    const filename = rawFilename.replace(/[^a-zA-Z0-9._-]/g, '_');

    return new NextResponse(arrayBuffer, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(job.file_size_bytes ?? arrayBuffer.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof ShareAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("[ShareExport] Failed to serve ZIP download:", error);
    return NextResponse.json({ error: "Failed to download ZIP" }, { status: 500 });
  }
}
