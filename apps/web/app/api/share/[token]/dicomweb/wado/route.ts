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
  const { supabase, allowedStudyInstanceUids } = auth;

  const objectUID = request.nextUrl.searchParams.get("objectUID");

  if (!objectUID) {
    return NextResponse.json({ error: "objectUID is required" }, { status: 400 });
  }

  // Lookup instance with study ownership check via allowed UIDs
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: instance, error: instanceError } = await (supabase as any)
    .from("imaging_instances")
    .select(`
      id,
      file_path,
      series:imaging_series!inner(
        study:imaging_studies!inner(
          study_instance_uid
        )
      )
    `)
    .eq("sop_instance_uid", objectUID)
    .single();

  if (instanceError || !instance) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Verify the study belongs to the allowed set
  const studyUid = (
    instance.series as { study: { study_instance_uid: string } }
  ).study.study_instance_uid;

  if (!allowedStudyInstanceUids.has(studyUid)) {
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
