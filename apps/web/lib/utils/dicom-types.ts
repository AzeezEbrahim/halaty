/**
 * Types and constants shared between the main-thread DICOM parser
 * (`dicom-parser.ts`) and the Web Worker (`dicom-parser.worker.ts`).
 *
 * Lives in its own file so the worker doesn't import back from
 * `dicom-parser.ts` — Turbopack rejects that as a circular dependency
 * with "Worker loader could not be created".
 */

/** Parsed DICOM metadata from a file */
export interface DicomMetadata {
  // Study level
  studyInstanceUid: string | null;
  studyDate: string | null; // YYYYMMDD format from DICOM
  studyDescription: string | null;

  // Series level
  seriesInstanceUid: string | null;
  seriesNumber: number | null;
  seriesDescription: string | null;

  // Instance level
  sopInstanceUid: string | null;
  sopClassUid: string | null;
  instanceNumber: number | null;

  // Technical
  modality: string | null;
  bodyPartExamined: string | null;

  // Patient (optional, may not be present)
  patientName: string | null;
  patientId: string | null;

  // Image info
  rows: number | null;
  columns: number | null;
  numberOfFrames: number | null;
}

/** DICOM tag definitions (tag -> keyword). */
export const DICOM_TAGS = {
  // Study level
  STUDY_INSTANCE_UID: "x0020000d",
  STUDY_DATE: "x00080020",
  STUDY_DESCRIPTION: "x00081030",

  // Series level
  SERIES_INSTANCE_UID: "x0020000e",
  SERIES_NUMBER: "x00200011",
  SERIES_DESCRIPTION: "x0008103e",

  // Instance level
  SOP_CLASS_UID: "x00080016",
  SOP_INSTANCE_UID: "x00080018",
  INSTANCE_NUMBER: "x00200013",

  // Technical
  MODALITY: "x00080060",
  BODY_PART_EXAMINED: "x00180015",

  // Patient
  PATIENT_NAME: "x00100010",
  PATIENT_ID: "x00100020",

  // Image
  ROWS: "x00280010",
  COLUMNS: "x00280011",
  NUMBER_OF_FRAMES: "x00280008",
} as const;
