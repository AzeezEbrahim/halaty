import { NextRequest, NextResponse } from "next/server";
import { authenticateShareDicomweb } from "../auth";

/**
 * WADO-URI: Retrieve DICOM Instance (share-based)
 * GET /api/share/{token}/dicomweb/wado?objectUID={sopInstanceUID}
 *
 * Downloads the raw DICOM file from Supabase Storage.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  const auth = await authenticateShareDicomweb(token, request);
  if (auth instanceof NextResponse) return auth;
  const { supabase, studyIdByUid } = auth;

  const objectUID = request.nextUrl.searchParams.get("objectUID");

  if (!objectUID) {
    return NextResponse.json({ error: "objectUID is required" }, { status: 400 });
  }

  // Scope the lookup to the exact `imaging_studies.id`s this share owns.
  // Without this filter, duplicate study rows with the same UID can each
  // own a row with this `sop_instance_uid`, and `.single()` errors with
  // multiple matches. We use `.limit(1).maybeSingle()` so the route is
  // tolerant of either 0 or N matches as long as one is allowed.
  const allowedStudyIds = Array.from(studyIdByUid.values());
  if (allowedStudyIds.length === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: instance, error: instanceError } = await (supabase as any)
    .from("imaging_instances")
    .select(`
      id,
      file_path,
      series:imaging_series!inner(study_id)
    `)
    .eq("sop_instance_uid", objectUID)
    .in("series.study_id", allowedStudyIds)
    .limit(1)
    .maybeSingle();

  if (instanceError || !instance) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Download DICOM file from storage
  const { data: fileData, error: downloadError } = await supabase.storage
    .from("imaging")
    .download(instance.file_path);

  if (downloadError || !fileData) {
    console.error("Share WADO download error:", downloadError);
    return NextResponse.json({ error: "Download failed" }, { status: 500 });
  }

  const arrayBuffer = await fileData.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/dicom",
      "Cache-Control": "private, max-age=86400, immutable",
      "Content-Length": buffer.length.toString(),
    },
  });
}
