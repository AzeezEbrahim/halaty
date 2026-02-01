/**
 * Default Tags
 *
 * Common tags for medical documents that users can quickly select.
 */

export const DEFAULT_DOCUMENT_TAGS = [
  "blood work",
  "lab results",
  "x-ray",
  "prescription",
  "discharge summary",
  "annual checkup",
  "vaccination",
  "insurance",
  "referral",
  "consultation notes",
  "MRI",
  "CT scan",
  "ultrasound",
  "ECG",
  "dental",
  "vision",
] as const;

export type DefaultDocumentTag = (typeof DEFAULT_DOCUMENT_TAGS)[number];
