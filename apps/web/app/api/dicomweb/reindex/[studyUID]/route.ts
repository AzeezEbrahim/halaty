import { NextResponse } from "next/server";
import { parseDicom } from "dicom-parser";
import { authenticateDicomweb } from "../../auth";

/**
 * Background re-indexer for DICOM metadata.
 * POST /api/dicomweb/reindex/{studyUID}
 *
 * Re-parses DICOM files from storage to fix instance_number (was
 * corrupted by uint16 bug) and cache dicom_metadata JSONB for all
 * uncached instances in the study. Runs with higher concurrency
 * and longer timeout than the per-series lazy-cache.
 */
export const maxDuration = 60; // Allow up to 60s for Vercel

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ studyUID: string }> }
) {
  const auth = await authenticateDicomweb();
  if (auth instanceof NextResponse) return auth;
  const { supabase, profileId } = auth;

  const { studyUID } = await params;

  // Verify study ownership
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: study, error: studyError } = await (supabase as any)
    .from("imaging_studies")
    .select("id")
    .eq("study_instance_uid", studyUID)
    .eq("profile_id", profileId)
    .single();

  if (studyError || !study) {
    return NextResponse.json({ reindexed: 0 });
  }

  // Get all uncached instances for this study
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: instances, error } = await (supabase as any)
    .from("imaging_instances")
    .select(`
      id,
      file_path,
      series:imaging_series!inner(study_id)
    `)
    .eq("series.study_id", study.id)
    .is("dicom_metadata", null);

  if (error || !instances || instances.length === 0) {
    return NextResponse.json({ reindexed: 0 });
  }

  const CONCURRENCY = 20;
  const TIME_BUDGET_MS = 55_000; // Leave 5s buffer before maxDuration
  const start = Date.now();
  let reindexed = 0;
  let timedOut = false;

  for (let i = 0; i < instances.length && !timedOut; i += CONCURRENCY) {
    const batch = instances.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (inst: { id: string; file_path: string }) => {
        if (timedOut) return;
        try {
          const { data: fileData, error: dlError } = await supabase.storage
            .from("imaging")
            .download(inst.file_path);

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
          const addTag = (kw: string, vr: string, v: string | number | null) => {
            if (v === null || v === undefined) return;
            metadata[kw] = { vr, Value: [v] };
          };
          const addPN = (kw: string, v: string | null) => {
            if (!v) return;
            metadata[kw] = { vr: "PN", Value: [{ Alphabetic: v }] };
          };
          const addMultiDS = (kw: string, raw: string | null) => {
            if (!raw) return;
            const vals = raw.split("\\").map(Number).filter((n) => !isNaN(n));
            if (vals.length > 0) metadata[kw] = { vr: "DS", Value: vals };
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
            .eq("id", inst.id);

          reindexed++;
        } catch (err) {
          console.error(`Reindex failed for ${inst.id}:`, err);
        }
      })
    );

    if (Date.now() - start > TIME_BUDGET_MS) {
      timedOut = true;
    }
  }

  console.log(`[reindex] ${studyUID}: ${reindexed}/${instances.length} instances reindexed${timedOut ? " (timed out)" : ""}`);

  return NextResponse.json({
    reindexed,
    total: instances.length,
    complete: !timedOut,
  });
}
