import { NextResponse } from "next/server";
import { authenticateDicomweb } from "../../../auth";
import { seriesToDicomJson } from "@/lib/utils/dicomweb";

/**
 * QIDO-RS: Search for Series within a Study
 * GET /api/dicomweb/studies/{studyUID}/series
 *
 * If series_description is null in the DB, attempts to pull it from
 * the first instance's cached dicom_metadata.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ studyUID: string }> }
) {
  const auth = await authenticateDicomweb();
  if (auth instanceof NextResponse) return auth;
  const { supabase, profileId } = auth;

  const { studyUID } = await params;

  // Find the study by UID + profile ownership
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: study, error: studyError } = await (supabase as any)
    .from("imaging_studies")
    .select("id, study_instance_uid")
    .eq("study_instance_uid", studyUID)
    .eq("profile_id", profileId)
    .single();

  if (studyError || !study) {
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  // Get all series with one instance's dicom_metadata as fallback for description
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
    console.error("QIDO series error:", seriesError);
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  // Non-renderable DICOM modalities (no pixel data — OHIF shows S:0 with warning)
  const NON_RENDERABLE = new Set(["PR", "SR", "KO", "SEG", "RTPLAN", "RTSTRUCT", "RTDOSE"]);

  const results = (seriesData ?? [])
    .filter((row: Record<string, unknown>) => {
      // Drop only when there are genuinely no images. Trust the joined
      // instances array as the source of truth — `image_count` is a
      // denormalized field that's been seen drifting to 0 in prod when the
      // upload pipeline races.
      const instances = row.instances as Array<{ dicom_metadata: Record<string, unknown> | null }> | null;
      const actualCount =
        (instances?.length ?? 0) || ((row.image_count as number) ?? 0);
      if (actualCount === 0) return false;

      if (instances && instances.length > 0) {
        for (const inst of instances) {
          if (inst.dicom_metadata) {
            const modalityTag = inst.dicom_metadata["00080060"] as { Value?: string[] } | undefined;
            if (modalityTag?.Value?.[0] && NON_RENDERABLE.has(modalityTag.Value[0].toUpperCase())) {
              return false;
            }
            break; // Only check first instance with metadata
          }
        }
      }
      return true;
    })
    .map((row: Record<string, unknown>) => {
      let description = row.series_description as string | null;
      const instances = row.instances as Array<{ dicom_metadata: Record<string, unknown> | null }> | null;

      // Fallback: pull SeriesDescription from first instance's cached metadata
      if (!description && instances && instances.length > 0) {
        for (const inst of instances) {
          if (inst.dicom_metadata) {
            const tag = inst.dicom_metadata["0008103E"] as { Value?: string[] } | undefined;
            if (tag?.Value?.[0]) {
              description = tag.Value[0];
              break;
            }
          }
        }
      }

      const reportedCount =
        (row.image_count as number) || (instances?.length ?? 0);

      return seriesToDicomJson({
        series_instance_uid: row.series_instance_uid as string,
        series_number: row.series_number as number | null,
        series_description: description,
        modality: row.modality as string,
        image_count: reportedCount,
        study_instance_uid: study.study_instance_uid as string,
      });
    });

  return NextResponse.json(results, {
    status: 200,
    headers: { "Content-Type": "application/dicom+json" },
  });
}
