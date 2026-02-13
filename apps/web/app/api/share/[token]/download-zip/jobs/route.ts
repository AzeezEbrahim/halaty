import { after, NextRequest, NextResponse } from "next/server";
import {
  authenticateShareOrThrow,
  createShareExportJob,
  runShareZipExportJob,
  ShareAccessError,
} from "@/lib/shares/share-zip-export-jobs";

/**
 * Create and start a background ZIP export job for a shared report.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  try {
    const { supabase, share } = await authenticateShareOrThrow(token, request);

    const job = await createShareExportJob(supabase, share.id);

    after(async () => {
      try {
        await runShareZipExportJob({
          supabase,
          jobId: job.id,
          shareId: share.id,
          caseStudyId: share.caseStudyId,
          shortCode: share.shortCode || token.slice(0, 8),
        });
      } catch (error) {
        console.error("[ShareExport] Background run failed:", error);
      }
    });

    return NextResponse.json({
      jobId: job.id,
      status: job.status,
      progressPercent: job.progress_percent,
    });
  } catch (error) {
    if (error instanceof ShareAccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("[ShareExport] Failed to start job:", error);
    return NextResponse.json({ error: "Failed to start ZIP export" }, { status: 500 });
  }
}
