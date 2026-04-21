import { NextResponse } from "next/server";
import { authenticateShareDicomweb } from "../../../../../auth";
import { instanceToDicomJson } from "@/lib/utils/dicomweb";

/**
 * QIDO-RS: Search for Instances within a Series (share-based)
 * GET /api/share/{token}/dicomweb/studies/{studyUID}/series/{seriesUID}/instances
 */
export async function GET(
  request: Request,
  {
    params,
  }: {
    params: Promise<{ token: string; studyUID: string; seriesUID: string }>;
  }
) {
  const { token, studyUID, seriesUID } = await params;

  const auth = await authenticateShareDicomweb(token, request);
  if (auth instanceof NextResponse) return auth;
  const { supabase, allowedStudyInstanceUids } = auth;

  if (!allowedStudyInstanceUids.has(studyUID)) {
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any)
    .from("imaging_instances")
    .select(`
      sop_instance_uid,
      sop_class_uid,
      instance_number,
      width,
      height,
      dicom_metadata,
      series:imaging_series!inner(
        series_instance_uid,
        study:imaging_studies!inner(
          study_instance_uid
        )
      )
    `)
    .eq("series.series_instance_uid", seriesUID)
    .eq("series.study.study_instance_uid", studyUID)
    .order("instance_number", { ascending: true });

  if (error) {
    console.error("Share QIDO instances error:", error);
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  const results = (data ?? []).map((row: Record<string, unknown>) =>
    instanceToDicomJson({
      sop_instance_uid: row.sop_instance_uid as string,
      sop_class_uid: row.sop_class_uid as string | null,
      instance_number: row.instance_number as number | null,
      width: row.width as number | null,
      height: row.height as number | null,
      dicom_metadata: row.dicom_metadata as Record<string, unknown> | null,
      series_instance_uid: seriesUID,
      study_instance_uid: studyUID,
    })
  );

  return NextResponse.json(results, {
    status: 200,
    headers: { "Content-Type": "application/dicom+json" },
  });
}
