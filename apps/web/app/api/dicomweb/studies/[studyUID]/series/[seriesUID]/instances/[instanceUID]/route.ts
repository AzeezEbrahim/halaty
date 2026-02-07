import { NextResponse } from "next/server";
import { authenticateDicomweb } from "../../../../../../auth";

/**
 * WADO-RS: Retrieve a single DICOM Instance by path
 * GET /api/dicomweb/studies/{studyUID}/series/{seriesUID}/instances/{instanceUID}
 *
 * OHIF uses this path to fetch the raw DICOM file for rendering.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ studyUID: string; seriesUID: string; instanceUID: string }> }
) {
  const auth = await authenticateDicomweb();
  if (auth instanceof NextResponse) return auth;
  const { supabase, profileId } = auth;

  const { studyUID, seriesUID, instanceUID } = await params;

  // Lookup instance with full ownership chain
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: instance, error } = await (supabase as any)
    .from("imaging_instances")
    .select(`
      id,
      file_path,
      series:imaging_series!inner(
        series_instance_uid,
        study:imaging_studies!inner(
          study_instance_uid,
          profile_id
        )
      )
    `)
    .eq("sop_instance_uid", instanceUID)
    .eq("series.series_instance_uid", seriesUID)
    .eq("series.study.study_instance_uid", studyUID)
    .eq("series.study.profile_id", profileId)
    .single();

  if (error || !instance) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Download from Supabase Storage
  const { data: fileData, error: dlError } = await supabase.storage
    .from("imaging")
    .download(instance.file_path);

  if (dlError || !fileData) {
    console.error("WADO-RS instance download error:", dlError);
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
