/**
 * One-time script to re-parse DICOM metadata for all instances.
 *
 * Fixes the uint16 bug where InstanceNumber, SeriesNumber were read as
 * binary uint16 from ASCII strings, giving garbage values (e.g., "1" → 8241).
 *
 * Usage: npx tsx scripts/reindex-dicom-metadata.ts
 */

import { createClient } from "@supabase/supabase-js";
import { parseDicom } from "dicom-parser";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_SERVICE_KEY) {
  console.error("SUPABASE_SERVICE_ROLE_KEY not set. Run with:\n  source apps/web/.env.local && npx tsx scripts/reindex-dicom-metadata.ts");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

const CONCURRENCY = 20;

async function reindexAll() {
  // Get all uncached instances
  const { data: instances, error } = await supabase
    .from("imaging_instances")
    .select("id, file_path")
    .is("dicom_metadata", null);

  if (error) {
    console.error("Failed to fetch instances:", error);
    process.exit(1);
  }

  console.log(`Found ${instances.length} uncached instances to reindex`);
  let done = 0;
  let failed = 0;

  for (let i = 0; i < instances.length; i += CONCURRENCY) {
    const batch = instances.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (inst) => {
        try {
          const { data: fileData, error: dlError } = await supabase.storage
            .from("imaging")
            .download(inst.file_path);

          if (dlError || !fileData) {
            failed++;
            return;
          }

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

          await supabase
            .from("imaging_instances")
            .update({
              dicom_metadata: metadata,
              sop_class_uid: sopClassUid,
              instance_number: instanceNum,
            })
            .eq("id", inst.id);

          done++;
        } catch {
          failed++;
        }
      })
    );

    const pct = Math.round(((i + batch.length) / instances.length) * 100);
    process.stdout.write(`\r  Progress: ${done + failed}/${instances.length} (${pct}%) — ${done} ok, ${failed} failed`);
  }

  console.log(`\n\nDone! Reindexed ${done} instances, ${failed} failures.`);
}

reindexAll();
