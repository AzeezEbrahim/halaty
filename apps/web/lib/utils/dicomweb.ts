/**
 * DICOMweb JSON formatting utilities.
 *
 * Maps PostgreSQL row data to the DICOM JSON model used by DICOMweb
 * (QIDO-RS / WADO-RS metadata responses).
 */

// ---------- Helpers ----------

type DicomValue = string | number | null | undefined;

/**
 * Build a single DICOM JSON tag object.
 * Returns `undefined` when value is null/undefined so it can be spread away.
 */
function tag(keyword: string, vr: string, value: DicomValue) {
  if (value === null || value === undefined) return undefined;
  return { [keyword]: { vr, Value: [value] } };
}

/**
 * Build a DICOM JSON tag for PN (Person Name) VR.
 * DICOM JSON requires PN values as `{ Alphabetic: "Last^First" }`.
 */
function pnTag(keyword: string, value: string | null | undefined) {
  if (!value) return undefined;
  return { [keyword]: { vr: "PN", Value: [{ Alphabetic: value }] } };
}

/**
 * Convert an ISO date string (YYYY-MM-DD) to DICOM DA (YYYYMMDD).
 */
export function formatDateToDicom(isoDate: string | null): string | null {
  if (!isoDate) return null;
  return isoDate.replace(/-/g, "").slice(0, 8);
}

// ---------- Row mappers ----------

interface StudyRow {
  study_instance_uid: string;
  study_date: string | null;
  modality: string;
  title: string;
  body_part: string | null;
  series_count: number;
  image_count: number;
  // Patient info (from profile join)
  patient_name?: string | null;
  patient_id?: string | null;
  patient_birth_date?: string | null;
  patient_sex?: string | null;
}

export function studyToDicomJson(row: StudyRow) {
  return {
    // StudyInstanceUID
    "0020000D": { vr: "UI", Value: [row.study_instance_uid] },
    // StudyDate
    ...tag("00080020", "DA", formatDateToDicom(row.study_date)),
    // Modality (study-level for convenience)
    ...tag("00080060", "CS", row.modality),
    // StudyDescription
    ...tag("00081030", "LO", row.title),
    // BodyPartExamined
    ...tag("00180015", "CS", row.body_part),
    // NumberOfStudyRelatedSeries
    "00201206": { vr: "IS", Value: [row.series_count] },
    // NumberOfStudyRelatedInstances
    "00201208": { vr: "IS", Value: [row.image_count] },
    // PatientName (PN VR requires { Alphabetic: "..." } object)
    ...pnTag("00100010", row.patient_name),
    // PatientID
    ...tag("00100020", "LO", row.patient_id),
    // PatientBirthDate
    ...tag("00100030", "DA", formatDateToDicom(row.patient_birth_date ?? null)),
    // PatientSex
    ...tag("00100040", "CS", row.patient_sex),
  };
}

interface SeriesRow {
  series_instance_uid: string;
  series_number: number | null;
  series_description: string | null;
  modality: string;
  image_count: number;
  study_instance_uid?: string;
}

export function seriesToDicomJson(row: SeriesRow) {
  return {
    // SeriesInstanceUID
    "0020000E": { vr: "UI", Value: [row.series_instance_uid] },
    // SeriesNumber
    ...tag("00200011", "IS", row.series_number),
    // SeriesDescription
    ...tag("0008103E", "LO", row.series_description),
    // Modality
    "00080060": { vr: "CS", Value: [row.modality] },
    // NumberOfSeriesRelatedInstances
    "00201209": { vr: "IS", Value: [row.image_count] },
    // StudyInstanceUID (optional, included when available)
    ...(row.study_instance_uid
      ? { "0020000D": { vr: "UI", Value: [row.study_instance_uid] } }
      : {}),
  };
}

interface InstanceRow {
  sop_instance_uid: string;
  sop_class_uid: string | null;
  instance_number: number | null;
  width: number | null;
  height: number | null;
  series_instance_uid?: string;
  study_instance_uid?: string;
  dicom_metadata?: Record<string, unknown> | null;
}

export function instanceToDicomJson(row: InstanceRow) {
  const base: Record<string, unknown> = {
    // SOPInstanceUID
    "00080018": { vr: "UI", Value: [row.sop_instance_uid] },
    // SOPClassUID
    ...tag("00080016", "UI", row.sop_class_uid),
    // InstanceNumber
    ...tag("00200013", "IS", row.instance_number),
    // Columns
    ...tag("00280011", "US", row.width),
    // Rows
    ...tag("00280010", "US", row.height),
    // StudyInstanceUID
    ...(row.study_instance_uid
      ? { "0020000D": { vr: "UI", Value: [row.study_instance_uid] } }
      : {}),
    // SeriesInstanceUID
    ...(row.series_instance_uid
      ? { "0020000E": { vr: "UI", Value: [row.series_instance_uid] } }
      : {}),
  };

  // Merge cached dicom_metadata JSONB if available.
  // base wins so SOPInstanceUID/SeriesInstanceUID/StudyInstanceUID stay
  // consistent with the DB columns used by the WADO lookup.
  if (row.dicom_metadata && typeof row.dicom_metadata === "object") {
    return { ...row.dicom_metadata, ...base };
  }

  return base;
}
