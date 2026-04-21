import type { Database } from '@workspace/supabase/types';

// =============================================================================
// Enum Types
// =============================================================================

export type RecordType = Database['public']['Enums']['record_type'];
export type DocumentFormat = Database['public']['Enums']['document_format'];
export type ImagingModality = Database['public']['Enums']['imaging_modality'];
export type ProcessingStatus = Database['public']['Enums']['processing_status'];

// =============================================================================
// Document Types
// =============================================================================

type DocumentsTable = Database['public']['Tables']['documents'];

/** Full document row from database */
export type Document = DocumentsTable['Row'];

/** Fields for inserting a new document */
export type DocumentInsert = DocumentsTable['Insert'];

/** Fields for updating an existing document */
export type DocumentUpdate = DocumentsTable['Update'];

/** Document with extracted data for display */
export interface DocumentWithExtractedData extends Document {
  labResults: LabResult[];
  vitalSigns: VitalSign[];
}

/** Document summary for list views */
export interface DocumentSummary {
  id: string;
  title: string;
  documentDate: string | null;
  hospitalName: string | null;
  fileFormat: DocumentFormat;
  fileSizeBytes: number;
  thumbnailPath: string | null;
  processingStatus: ProcessingStatus;
  createdAt: string;
}

// =============================================================================
// Imaging Types
// =============================================================================

type ImagingStudiesTable = Database['public']['Tables']['imaging_studies'];
type ImagingSeriesTable = Database['public']['Tables']['imaging_series'];
type ImagingInstancesTable = Database['public']['Tables']['imaging_instances'];

/** Full imaging study row from database */
export type ImagingStudy = ImagingStudiesTable['Row'];

/** Fields for inserting a new imaging study */
export type ImagingStudyInsert = ImagingStudiesTable['Insert'];

/** Fields for updating an existing imaging study */
export type ImagingStudyUpdate = ImagingStudiesTable['Update'];

/** Full imaging series row from database */
export type ImagingSeries = ImagingSeriesTable['Row'];

/** Fields for inserting a new imaging series */
export type ImagingSeriesInsert = ImagingSeriesTable['Insert'];

/** Full imaging instance row from database */
export type ImagingInstance = ImagingInstancesTable['Row'];

/** Fields for inserting a new imaging instance */
export type ImagingInstanceInsert = ImagingInstancesTable['Insert'];

/** Imaging study with nested series and instances */
export interface ImagingStudyWithSeries extends ImagingStudy {
  series: (ImagingSeries & { instances: ImagingInstance[] })[];
}

/** Imaging study summary for list views */
export interface ImagingStudySummary {
  id: string;
  title: string;
  studyDate: string | null;
  modality: ImagingModality;
  bodyPart: string | null;
  seriesCount: number;
  imageCount: number;
  totalSizeBytes: number;
  processingStatus: ProcessingStatus;
  createdAt: string;
}

// =============================================================================
// Lab Result Types
// =============================================================================

type LabResultsTable = Database['public']['Tables']['lab_results'];

/** Full lab result row from database */
export type LabResult = LabResultsTable['Row'];

/** Fields for inserting a new lab result */
export type LabResultInsert = LabResultsTable['Insert'];

/** Fields for updating an existing lab result */
export type LabResultUpdate = LabResultsTable['Update'];

/** Lab result with status indicators */
export interface LabResultWithStatus extends LabResult {
  statusLabel: 'normal' | 'low' | 'high' | 'critical';
  statusColor: 'green' | 'yellow' | 'red';
}

/** Lab results grouped by test name for trends */
export interface LabResultTrend {
  testName: string;
  unit: string;
  results: {
    date: string;
    value: number;
    isAbnormal: boolean;
    isCritical: boolean;
  }[];
}

// =============================================================================
// Vital Signs Types
// =============================================================================

type VitalSignsTable = Database['public']['Tables']['vital_signs'];

/** Full vital sign row from database */
export type VitalSign = VitalSignsTable['Row'];

/** Fields for inserting a new vital sign */
export type VitalSignInsert = VitalSignsTable['Insert'];

/** Fields for updating an existing vital sign */
export type VitalSignUpdate = VitalSignsTable['Update'];

/** Common vital sign types */
export const VITAL_TYPES = [
  'blood_pressure',
  'heart_rate',
  'temperature',
  'respiratory_rate',
  'oxygen_saturation',
  'weight',
  'height',
  'bmi',
] as const;
export type VitalType = (typeof VITAL_TYPES)[number];

/** Vital sign display info */
export interface VitalSignDisplay {
  type: VitalType;
  label: string;
  unit: string;
  icon: string;
  normalRange?: { min: number; max: number };
}
