import { NextResponse } from "next/server";
import { parseDicom } from "dicom-parser";
import { authenticateDicomweb } from "../../../../../auth";
import { instanceToDicomJson } from "@/lib/utils/dicomweb";

/**
 * WADO-RS: Retrieve Series Metadata
 * GET /api/dicomweb/studies/{studyUID}/series/{seriesUID}/metadata
 *
 * Returns DICOM JSON metadata for all instances in the series.
 * Lazy-caches metadata for old studies that lack `dicom_metadata`.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ studyUID: string; seriesUID: string }> }
) {
  const auth = await authenticateDicomweb();
  if (auth instanceof NextResponse) return auth;
  const { supabase, profileId } = auth;

  const { studyUID, seriesUID } = await params;

  // Fetch all instances for this series with ownership join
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
        study:imaging_studies!inner(
          study_instance_uid,
          profile_id
        )
      )
    `)
    .eq("series.series_instance_uid", seriesUID)
    .eq("series.study.study_instance_uid", studyUID)
    .eq("series.study.profile_id", profileId)
    .order("instance_number", { ascending: true });

  if (error) {
    console.error("WADO-RS metadata error:", error);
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

  // Separate instances that need lazy caching from those already cached
  const uncachedInstances: Array<{ id: string; file_path: string; index: number }> = [];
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

  for (let i = 0; i < typedInstances.length; i++) {
    const inst = typedInstances[i]!;
    if (!inst.dicom_metadata) {
      uncachedInstances.push({ id: inst.id, file_path: inst.file_path, index: i });
    }
  }

  // Lazy-parse and cache metadata for instances that don't have it.
  // Uses a time budget so we don't block the response for huge series.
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
            // VR US — binary 16-bit unsigned integer (Rows, Columns, BitsAllocated, etc.)
            const getUS = (tag: string): number | null => {
              try { return dataSet.uint16(tag) ?? null; }
              catch { return null; }
            };
            // VR IS — ASCII-encoded integer string (InstanceNumber, SeriesNumber, etc.)
            const getIS = (tag: string): number | null => {
              try {
                const raw = dataSet.string(tag)?.trim();
                if (!raw) return null;
                const num = parseInt(raw, 10);
                return isNaN(num) ? null : num;
              }
              catch { return null; }
            };

            // Build rich DICOMweb metadata object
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
            addTag("00080016", "UI", sopClassUid);                          // SOPClassUID
            addTag("00080018", "UI", getString("x00080018"));               // SOPInstanceUID
            addTag("0020000D", "UI", getString("x0020000d"));               // StudyInstanceUID
            addTag("0020000E", "UI", getString("x0020000e"));               // SeriesInstanceUID
            addTag("00080020", "DA", getString("x00080020"));               // StudyDate
            addTag("00080060", "CS", getString("x00080060"));               // Modality
            addTag("00200013", "IS", instanceNum);                          // InstanceNumber
            addTag("00200011", "IS", getIS("x00200011"));                   // SeriesNumber
            addTag("00280010", "US", getUS("x00280010"));                   // Rows
            addTag("00280011", "US", getUS("x00280011"));                   // Columns
            addTag("00280100", "US", getUS("x00280100"));                   // BitsAllocated
            addTag("00280101", "US", getUS("x00280101"));                   // BitsStored
            addTag("00280102", "US", getUS("x00280102"));                   // HighBit
            addTag("00280103", "US", getUS("x00280103"));                   // PixelRepresentation
            addTag("00280004", "CS", getString("x00280004"));               // PhotometricInterpretation
            addTag("00280002", "US", getUS("x00280002"));                   // SamplesPerPixel
            addTag("00280008", "IS", getIS("x00280008"));                   // NumberOfFrames
            addMultiDS("00281050", getString("x00281050"));                  // WindowCenter
            addMultiDS("00281051", getString("x00281051"));                  // WindowWidth
            addMultiDS("00281052", getString("x00281052"));                  // RescaleIntercept
            addMultiDS("00281053", getString("x00281053"));                  // RescaleSlope
            addTag("00080008", "CS", getString("x00080008"));               // ImageType
            addTag("00185100", "CS", getString("x00185100"));               // PatientPosition
            addMultiDS("00200032", getString("x00200032"));                  // ImagePositionPatient
            addMultiDS("00200037", getString("x00200037"));                  // ImageOrientationPatient
            addMultiDS("00280030", getString("x00280030"));                  // PixelSpacing
            addMultiDS("00180050", getString("x00180050"));                  // SliceThickness
            addMultiDS("00180088", getString("x00180088"));                  // SpacingBetweenSlices
            addTag("00201041", "DS", getString("x00201041"));               // SliceLocation
            addTag("00200052", "UI", getString("x00200052"));               // FrameOfReferenceUID
            addTag("0008103E", "LO", getString("x0008103e"));               // SeriesDescription
            addTag("00081030", "LO", getString("x00081030"));               // StudyDescription
            addPN("00100010", getString("x00100010"));                       // PatientName
            addTag("00100020", "LO", getString("x00100020"));               // PatientID
            addTag("00100030", "DA", getString("x00100030"));               // PatientBirthDate
            addTag("00100040", "CS", getString("x00100040"));               // PatientSex
            addTag("00180015", "CS", getString("x00180015"));               // BodyPartExamined
            addTag("00080070", "LO", getString("x00080070"));               // Manufacturer
            addTag("00081090", "LO", getString("x00081090"));               // ManufacturerModelName
            addTag("00181030", "LO", getString("x00181030"));               // ProtocolName

            // Persist metadata + fix the buggy instance_number in the DB
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (supabase as any)
              .from("imaging_instances")
              .update({
                dicom_metadata: metadata,
                sop_class_uid: sopClassUid,
                instance_number: instanceNum,
              })
              .eq("id", id);

            // Update in-memory for this response
            typedInstances[index]!.dicom_metadata = metadata;
            if (sopClassUid) {
              typedInstances[index]!.sop_class_uid = sopClassUid;
            }
          } catch (err) {
            console.error(`Lazy-cache metadata failed for instance ${id}:`, err);
          }
        })
      );

      if (Date.now() - start > TIME_BUDGET_MS) {
        timedOut = true;
        console.log(`[metadata] Time budget expired after ${i + CONCURRENCY}/${uncachedInstances.length} instances`);
      }
    }
  }

  // Build final DICOM JSON response
  const results = typedInstances.map((inst) =>
    instanceToDicomJson({
      sop_instance_uid: inst.sop_instance_uid,
      sop_class_uid: inst.sop_class_uid,
      instance_number: inst.instance_number,
      width: inst.width,
      height: inst.height,
      dicom_metadata: inst.dicom_metadata,
      series_instance_uid: seriesUID,
      study_instance_uid: studyUID,
    })
  );

  return NextResponse.json(results, {
    status: 200,
    headers: { "Content-Type": "application/dicom+json" },
  });
}
