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
  const { supabase, studyIdByUid } = auth;

  // Resolve to the exact `imaging_studies.id` this share points at —
  // looking up by `study_instance_uid` alone errored with `.single()`
  // when duplicate rows existed (no UNIQUE constraint on the column),
  // which silently returned [] and made OHIF spin forever.
  const studyId = studyIdByUid.get(studyUID);
  if (!studyId) {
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
    .eq("study_id", studyId)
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
      // Drop only when there are genuinely no images. Trust the joined
      // instances array as the source of truth — `image_count` is a
      // denormalized field that's been seen drifting to 0 in prod when the
      // upload pipeline races, which previously made this endpoint return
      // [] and stalled the OHIF viewer forever.
      const instances = row.instances as Array<{
        dicom_metadata: Record<string, unknown> | null;
      }> | null;
      const actualCount =
        (instances?.length ?? 0) || ((row.image_count as number) ?? 0);
      if (actualCount === 0) return false;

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
      const instances = row.instances as Array<{
        dicom_metadata: Record<string, unknown> | null;
      }> | null;

      if (!description && instances && instances.length > 0) {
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

      const reportedCount =
        (row.image_count as number) || (instances?.length ?? 0);

      return seriesToDicomJson({
        series_instance_uid: row.series_instance_uid as string,
        series_number: row.series_number as number | null,
        series_description: description,
        modality: row.modality as string,
        image_count: reportedCount,
        study_instance_uid: studyUID,
      });
    });

  return NextResponse.json(results, {
    status: 200,
    headers: { "Content-Type": "application/dicom+json" },
  });
}
