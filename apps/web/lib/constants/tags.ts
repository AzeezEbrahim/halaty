export const DEFAULT_DOCUMENT_TAGS = [
  "lab tests",
  "medication",
  "vital sign",
  "diagnosis",
] as const;

export type DefaultDocumentTag = (typeof DEFAULT_DOCUMENT_TAGS)[number];

/**
 * Translation keys for default document tags.
 * The tag value (English) is stored in the DB; the label is shown in the UI.
 */
export const DOCUMENT_TAG_KEYS: Record<DefaultDocumentTag, string> = {
  "lab tests": "tags.labTests",
  "medication": "tags.medication",
  "vital sign": "tags.vitalSign",
  "diagnosis": "tags.diagnosis",
};
