import { NextRequest, NextResponse } from "next/server";
import { authenticateDicomweb } from "../auth";

/**
 * WADO-RS: Retrieve DICOM Instance
 * GET /api/dicomweb/wado?objectUID={sopInstanceUID}
 *
 * Downloads the raw DICOM file from Supabase Storage and returns it.
 * Browser caches the response for 24 hours (DICOM files are immutable).
 */
export async function GET(request: NextRequest) {
  const auth = await authenticateDicomweb();
  if (auth instanceof NextResponse) return auth;
  const { supabase, profileId } = auth;

  const objectUID = request.nextUrl.searchParams.get("objectUID");

  if (!objectUID) {
    return NextResponse.json({ error: "objectUID is required" }, { status: 400 });
  }

  // Lookup instance by SOP Instance UID with ownership join
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: instance, error: instanceError } = await (supabase as any)
    .from("imaging_instances")
    .select(`
      id,
      file_path,
      series:imaging_series!inner(
        study:imaging_studies!inner(
          profile_id
        )
      )
    `)
    .eq("sop_instance_uid", objectUID)
    .eq("series.study.profile_id", profileId)
    .single();

  if (instanceError || !instance) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Download DICOM file from storage
  const { data: fileData, error: downloadError } = await supabase.storage
    .from("imaging")
    .download(instance.file_path);

  if (downloadError || !fileData) {
    console.error("WADO download error:", downloadError);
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
