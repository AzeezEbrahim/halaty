import type { ImagingModality } from "@workspace/types/records";

export const IMAGING_MODALITIES: ImagingModality[] = [
  "CT",
  "MRI",
  "XRAY",
  "US",
  "PET",
  "MAMMO",
  "OTHER",
];

export const IMAGING_MODALITY_LABELS: Record<ImagingModality, string> = {
  CT: "CT Scan",
  MRI: "MRI",
  XRAY: "X-Ray",
  US: "Ultrasound",
  PET: "PET Scan",
  MAMMO: "Mammography",
  OTHER: "Other",
};

export const IMAGING_MODALITY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "all", label: "All Modalities" },
  ...IMAGING_MODALITIES.map((value) => ({
    value,
    label: IMAGING_MODALITY_LABELS[value],
  })),
];

export const IMAGING_FILE_EXTENSIONS = [".dcm", ".dicom"];
