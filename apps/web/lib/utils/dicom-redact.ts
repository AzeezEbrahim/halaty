import type { ProfileVisibility } from "@/lib/share/profile-visibility";

// DICOM patient-identity tags (DICOMweb JSON keys are the 8-hex group+element).
const PATIENT_NAME = "00100010"; // PatientName
const PATIENT_ID = "00100020"; // PatientID
const PATIENT_BIRTH_DATE = "00100030"; // PatientBirthDate
const PATIENT_SEX = "00100040"; // PatientSex

/**
 * Redact patient-identity tags from a DICOMweb-JSON metadata object for a
 * SHARED study, honoring the case study's profile_visibility. Mirrors the
 * on-page viewer / PDF redaction so a recipient can't read the patient's name,
 * DOB, or sex from the DICOM tags when the owner chose to hide them.
 *
 * Default is SHOWN (only redacts when a flag is explicitly false). Returns a
 * shallow copy — never mutates the cached dicom_metadata (the owner's own,
 * authenticated viewer must still see full data).
 */
export function redactDicomPatientTags(
  metadata: Record<string, unknown> | null | undefined,
  visibility: ProfileVisibility | null | undefined
): Record<string, unknown> | null {
  if (!metadata) return metadata ?? null;
  const vis = visibility ?? {};
  const out: Record<string, unknown> = { ...metadata };
  if (vis.showName === false) {
    delete out[PATIENT_NAME];
    delete out[PATIENT_ID];
  }
  if (vis.showDateOfBirth === false) delete out[PATIENT_BIRTH_DATE];
  if (vis.showGender === false) delete out[PATIENT_SEX];
  return out;
}
