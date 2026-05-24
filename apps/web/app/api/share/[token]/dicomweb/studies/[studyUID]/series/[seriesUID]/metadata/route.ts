import { NextResponse } from "next/server";
import { parseDicom } from "dicom-parser";
import { authenticateShareDicomweb } from "../../../../../auth";
import { instanceToDicomJson } from "@/lib/utils/dicomweb";
import { redactDicomPatientTags } from "@/lib/utils/dicom-redact";

/**
 * WADO-RS: Retrieve Series Metadata (share-based)
 * GET /api/share/{token}/dicomweb/studies/{studyUID}/series/{seriesUID}/metadata
 *
 * Lazy-caches metadata for instances that lack dicom_metadata.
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
  const { supabase, studyIdByUid, profileVisibility } = auth;

  // Pin to the exact `imaging_studies.id` this share points at — see
  // the comment on `studyIdByUid` in `auth.ts`. Filtering by UID alone
  // pulls duplicate study rows and multiplies the metadata list.
  const studyId = studyIdByUid.get(studyUID);
  if (!studyId) {
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: instances, error } = await (supabase as any)
    .from("imaging_instances")
    .select(`
      id,
      sop_instance_uid,
      sop_class_uid,
      instance_number,
      width,
      height,
      file_path,
      dicom_metadata,
      series:imaging_series!inner(
        series_instance_uid,
        study_id
      )
    `)
    .eq("series.series_instance_uid", seriesUID)
    .eq("series.study_id", studyId)
    .order("instance_number", { ascending: true });

  if (error) {
    console.error("Share WADO-RS metadata error:", error);
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  if (!instances || instances.length === 0) {
    return NextResponse.json([], {
      status: 200,
      headers: { "Content-Type": "application/dicom+json" },
    });
  }

  // Lazy-cache uncached instances
  const typedInstances = instances as Array<{
    id: string;
    sop_instance_uid: string;
    sop_class_uid: string | null;
    instance_number: number | null;
    width: number | null;
    height: number | null;
    file_path: string;
    dicom_metadata: Record<string, unknown> | null;
  }>;

  const uncachedInstances: Array<{
    id: string;
    file_path: string;
    index: number;
  }> = [];

  for (let i = 0; i < typedInstances.length; i++) {
    const inst = typedInstances[i]!;
    if (!inst.dicom_metadata) {
      uncachedInstances.push({ id: inst.id, file_path: inst.file_path, index: i });
    }
  }

  if (uncachedInstances.length > 0) {
    const CONCURRENCY = 15;
    const TIME_BUDGET_MS = 15_000;
    const start = Date.now();
    let timedOut = false;

    for (let i = 0; i < uncachedInstances.length && !timedOut; i += CONCURRENCY) {
      const batch = uncachedInstances.slice(i, i + CONCURRENCY);
      await Promise.all(
        batch.map(async ({ id, file_path, index }) => {
          if (timedOut) return;
          try {
            const { data: fileData, error: dlError } = await supabase.storage
              .from("imaging")
              .download(file_path);

            if (dlError || !fileData) return;

            const arrayBuffer = await fileData.arrayBuffer();
            const byteArray = new Uint8Array(arrayBuffer);
            const dataSet = parseDicom(byteArray);

            const getString = (tag: string): string | null => {
              try { return dataSet.string(tag)?.trim() || null; }
              catch { return null; }
            };
            const getUS = (tag: string): number | null => {
              try { return dataSet.uint16(tag) ?? null; }
              catch { return null; }
            };
            const getIS = (tag: string): number | null => {
              try {
                const raw = dataSet.string(tag)?.trim();
                if (!raw) return null;
                const num = parseInt(raw, 10);
                return isNaN(num) ? null : num;
              }
              catch { return null; }
            };

            const metadata: Record<string, unknown> = {};
            const addTag = (keyword: string, vr: string, value: string | number | null) => {
              if (value === null || value === undefined) return;
              metadata[keyword] = { vr, Value: [value] };
            };
            const addPN = (keyword: string, value: string | null) => {
              if (!value) return;
              metadata[keyword] = { vr: "PN", Value: [{ Alphabetic: value }] };
            };
            const addMultiDS = (keyword: string, raw: string | null) => {
              if (!raw) return;
              const values = raw.split("\\").map(Number).filter((v) => !isNaN(v));
              if (values.length > 0) {
                metadata[keyword] = { vr: "DS", Value: values };
              }
            };

            const sopClassUid = getString("x00080016");
            const instanceNum = getIS("x00200013");
            addTag("00080016", "UI", sopClassUid);
            addTag("00080018", "UI", getString("x00080018"));
            addTag("0020000D", "UI", getString("x0020000d"));
            addTag("0020000E", "UI", getString("x0020000e"));
            addTag("00080020", "DA", getString("x00080020"));
            addTag("00080060", "CS", getString("x00080060"));
            addTag("00200013", "IS", instanceNum);
            addTag("00200011", "IS", getIS("x00200011"));
            addTag("00280010", "US", getUS("x00280010"));
            addTag("00280011", "US", getUS("x00280011"));
            addTag("00280100", "US", getUS("x00280100"));
            addTag("00280101", "US", getUS("x00280101"));
            addTag("00280102", "US", getUS("x00280102"));
            addTag("00280103", "US", getUS("x00280103"));
            addTag("00280004", "CS", getString("x00280004"));
            addTag("00280002", "US", getUS("x00280002"));
            addTag("00280008", "IS", getIS("x00280008"));
            addMultiDS("00281050", getString("x00281050"));
            addMultiDS("00281051", getString("x00281051"));
            addMultiDS("00281052", getString("x00281052"));
            addMultiDS("00281053", getString("x00281053"));
            addTag("00080008", "CS", getString("x00080008"));
            addTag("00185100", "CS", getString("x00185100"));
            addMultiDS("00200032", getString("x00200032"));
            addMultiDS("00200037", getString("x00200037"));
            addMultiDS("00280030", getString("x00280030"));
            addMultiDS("00180050", getString("x00180050"));
            addMultiDS("00180088", getString("x00180088"));
            addTag("00201041", "DS", getString("x00201041"));
            addTag("00200052", "UI", getString("x00200052"));
            addTag("0008103E", "LO", getString("x0008103e"));
            addTag("00081030", "LO", getString("x00081030"));
            addPN("00100010", getString("x00100010"));
            addTag("00100020", "LO", getString("x00100020"));
            addTag("00100030", "DA", getString("x00100030"));
            addTag("00100040", "CS", getString("x00100040"));
            addTag("00180015", "CS", getString("x00180015"));
            addTag("00080070", "LO", getString("x00080070"));
            addTag("00081090", "LO", getString("x00081090"));
            addTag("00181030", "LO", getString("x00181030"));

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (supabase as any)
              .from("imaging_instances")
              .update({
                dicom_metadata: metadata,
                sop_class_uid: sopClassUid,
                instance_number: instanceNum,
              })
              .eq("id", id);

            typedInstances[index]!.dicom_metadata = metadata;
            if (sopClassUid) {
              typedInstances[index]!.sop_class_uid = sopClassUid;
            }
          } catch (err) {
            console.error(`Share lazy-cache metadata failed for instance ${id}:`, err);
          }
        })
      );

      if (Date.now() - start > TIME_BUDGET_MS) {
        timedOut = true;
      }
    }
  }

  const results = typedInstances.map((inst) =>
    instanceToDicomJson({
      sop_instance_uid: inst.sop_instance_uid,
      sop_class_uid: inst.sop_class_uid,
      instance_number: inst.instance_number,
      width: inst.width,
      height: inst.height,
      // Redact patient-identity tags (name/DOB/sex) per the share's
      // profile_visibility — the owner's own viewer is unaffected.
      dicom_metadata: redactDicomPatientTags(inst.dicom_metadata, profileVisibility),
      series_instance_uid: seriesUID,
      study_instance_uid: studyUID,
    })
  );

  return NextResponse.json(results, {
    status: 200,
    headers: { "Content-Type": "application/dicom+json" },
  });
}
