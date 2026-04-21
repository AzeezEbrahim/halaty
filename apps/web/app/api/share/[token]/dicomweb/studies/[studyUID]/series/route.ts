import { NextResponse } from "next/server";
import { authenticateShareDicomweb } from "../../../auth";
import { seriesToDicomJson } from "@/lib/utils/dicomweb";

/**
 * QIDO-RS: Search for Series within a Study (share-based)
 * GET /api/share/{token}/dicomweb/studies/{studyUID}/series
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string; studyUID: string }> }
) {
  const { token, studyUID } = await params;

  const auth = await authenticateShareDicomweb(token, request);
  if (auth instanceof NextResponse) return auth;
  const { supabase, allowedStudyInstanceUids } = auth;

  // Validate study is in the allowed set
  if (!allowedStudyInstanceUids.has(studyUID)) {
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  // Find the study
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: study, error: studyError } = await (supabase as any)
    .from("imaging_studies")
    .select("id, study_instance_uid")
    .eq("study_instance_uid", studyUID)
    .single();

  if (studyError || !study) {
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  // Get all series with instance metadata for description fallback
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: seriesData, error: seriesError } = await (supabase as any)
    .from("imaging_series")
    .select(`
      series_instance_uid,
      series_number,
      series_description,
      modality,
      image_count,
      instances:imaging_instances(dicom_metadata)
    `)
    .eq("study_id", study.id)
    .order("image_count", { ascending: false });

  if (seriesError) {
    console.error("Share QIDO series error:", seriesError);
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  const NON_RENDERABLE = new Set([
    "PR", "SR", "KO", "SEG", "RTPLAN", "RTSTRUCT", "RTDOSE",
  ]);

  const results = (seriesData ?? [])
    .filter((row: Record<string, unknown>) => {
      if ((row.image_count as number) === 0) return false;

      const instances = row.instances as Array<{
        dicom_metadata: Record<string, unknown> | null;
      }> | null;
      if (instances && instances.length > 0) {
        for (const inst of instances) {
          if (inst.dicom_metadata) {
            const modalityTag = inst.dicom_metadata["00080060"] as
              | { Value?: string[] }
              | undefined;
            if (
              modalityTag?.Value?.[0] &&
              NON_RENDERABLE.has(modalityTag.Value[0].toUpperCase())
            ) {
              return false;
            }
            break;
          }
        }
      }
      return true;
    })
    .map((row: Record<string, unknown>) => {
      let description = row.series_description as string | null;

      if (!description) {
        const instances = row.instances as Array<{
          dicom_metadata: Record<string, unknown> | null;
        }> | null;
        if (instances && instances.length > 0) {
          for (const inst of instances) {
            if (inst.dicom_metadata) {
              const tag = inst.dicom_metadata["0008103E"] as
                | { Value?: string[] }
                | undefined;
              if (tag?.Value?.[0]) {
                description = tag.Value[0];
                break;
              }
            }
          }
        }
      }

      return seriesToDicomJson({
        series_instance_uid: row.series_instance_uid as string,
        series_number: row.series_number as number | null,
        series_description: description,
        modality: row.modality as string,
        image_count: row.image_count as number,
        study_instance_uid: study.study_instance_uid as string,
      });
    });

  return NextResponse.json(results, {
    status: 200,
    headers: { "Content-Type": "application/dicom+json" },
  });
}
