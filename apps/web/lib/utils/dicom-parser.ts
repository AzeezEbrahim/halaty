import { parseDicom } from 'dicom-parser';

// Debug: Log that the module was loaded
console.log('[dicom-parser] Module loaded, parseDicom:', typeof parseDicom);

/**
 * Parsed DICOM metadata from a file
 */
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

/**
 * Grouped DICOM files by study and series
 */
export interface DicomStudyGroup {
  studyInstanceUid: string;
  studyDate: string | null;
  studyDescription: string | null;
  modality: string | null;
  bodyPartExamined: string | null;
  patientName: string | null;
  series: DicomSeriesGroup[];
  totalFiles: number;
}

export interface DicomSeriesGroup {
  seriesInstanceUid: string;
  seriesNumber: number | null;
  seriesDescription: string | null;
  modality: string | null;
  files: DicomFileInfo[];
}

export interface DicomFileInfo {
  file: File;
  metadata: DicomMetadata;
  instanceNumber: number | null;
}

/**
 * DICOM tag definitions (tag -> keyword)
 */
const DICOM_TAGS = {
  // Study level
  STUDY_INSTANCE_UID: 'x0020000d',
  STUDY_DATE: 'x00080020',
  STUDY_DESCRIPTION: 'x00081030',

  // Series level
  SERIES_INSTANCE_UID: 'x0020000e',
  SERIES_NUMBER: 'x00200011',
  SERIES_DESCRIPTION: 'x0008103e',

  // Instance level
  SOP_INSTANCE_UID: 'x00080018',
  INSTANCE_NUMBER: 'x00200013',

  // Technical
  MODALITY: 'x00080060',
  BODY_PART_EXAMINED: 'x00180015',

  // Patient
  PATIENT_NAME: 'x00100010',
  PATIENT_ID: 'x00100020',

  // Image
  ROWS: 'x00280010',
  COLUMNS: 'x00280011',
  NUMBER_OF_FRAMES: 'x00280008',
};

/**
 * Parse a DICOM file and extract metadata
 */
export async function parseDicomFile(file: File): Promise<DicomMetadata | null> {
  try {
    console.log('[parseDicomFile] Parsing file:', file.name, 'size:', file.size);

    // Verify parseDicom is available
    if (typeof parseDicom !== 'function') {
      console.error('[parseDicomFile] parseDicom is not a function!', typeof parseDicom);
      return null;
    }

    const arrayBuffer = await file.arrayBuffer();
    console.log('[parseDicomFile] Got arrayBuffer, size:', arrayBuffer.byteLength);

    const byteArray = new Uint8Array(arrayBuffer);
    console.log('[parseDicomFile] Created Uint8Array, calling parseDicom...');

    const dataSet = parseDicom(byteArray);
    console.log('[parseDicomFile] Parsed successfully, dataSet:', dataSet ? 'valid' : 'null');

    const getString = (tag: string): string | null => {
      try {
        const value = dataSet.string(tag);
        return value?.trim() || null;
      } catch {
        return null;
      }
    };

    const getInt = (tag: string): number | null => {
      try {
        const value = dataSet.uint16(tag) ?? dataSet.int16(tag);
        return value ?? null;
      } catch {
        return null;
      }
    };

    return {
      studyInstanceUid: getString(DICOM_TAGS.STUDY_INSTANCE_UID),
      studyDate: getString(DICOM_TAGS.STUDY_DATE),
      studyDescription: getString(DICOM_TAGS.STUDY_DESCRIPTION),

      seriesInstanceUid: getString(DICOM_TAGS.SERIES_INSTANCE_UID),
      seriesNumber: getInt(DICOM_TAGS.SERIES_NUMBER),
      seriesDescription: getString(DICOM_TAGS.SERIES_DESCRIPTION),

      sopInstanceUid: getString(DICOM_TAGS.SOP_INSTANCE_UID),
      instanceNumber: getInt(DICOM_TAGS.INSTANCE_NUMBER),

      modality: getString(DICOM_TAGS.MODALITY),
      bodyPartExamined: getString(DICOM_TAGS.BODY_PART_EXAMINED),

      patientName: getString(DICOM_TAGS.PATIENT_NAME),
      patientId: getString(DICOM_TAGS.PATIENT_ID),

      rows: getInt(DICOM_TAGS.ROWS),
      columns: getInt(DICOM_TAGS.COLUMNS),
      numberOfFrames: getInt(DICOM_TAGS.NUMBER_OF_FRAMES),
    };
  } catch (error) {
    console.error('Failed to parse DICOM file:', file.name, error);
    return null;
  }
}

/**
 * Parse multiple DICOM files and group them by study/series
 */
export async function parseDicomFiles(
  files: File[],
  onProgress?: (current: number, total: number) => void
): Promise<DicomStudyGroup[]> {
  const studies = new Map<string, DicomStudyGroup>();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (!file) continue;

    onProgress?.(i + 1, files.length);

    const metadata = await parseDicomFile(file);
    if (!metadata || !metadata.studyInstanceUid) {
      continue; // Skip files that can't be parsed or don't have study UID
    }

    const studyUid = metadata.studyInstanceUid;
    const seriesUid = metadata.seriesInstanceUid || 'unknown';

    // Get or create study group
    let study = studies.get(studyUid);
    if (!study) {
      study = {
        studyInstanceUid: studyUid,
        studyDate: metadata.studyDate,
        studyDescription: metadata.studyDescription,
        modality: metadata.modality,
        bodyPartExamined: metadata.bodyPartExamined,
        patientName: metadata.patientName,
        series: [],
        totalFiles: 0,
      };
      studies.set(studyUid, study);
    }

    // Update study-level metadata if not set (use first valid value found)
    if (!study.studyDate && metadata.studyDate) study.studyDate = metadata.studyDate;
    if (!study.studyDescription && metadata.studyDescription) study.studyDescription = metadata.studyDescription;
    if (!study.modality && metadata.modality) study.modality = metadata.modality;
    if (!study.bodyPartExamined && metadata.bodyPartExamined) study.bodyPartExamined = metadata.bodyPartExamined;
    if (!study.patientName && metadata.patientName) study.patientName = metadata.patientName;

    // Get or create series group
    let series = study.series.find(s => s.seriesInstanceUid === seriesUid);
    if (!series) {
      series = {
        seriesInstanceUid: seriesUid,
        seriesNumber: metadata.seriesNumber,
        seriesDescription: metadata.seriesDescription,
        modality: metadata.modality,
        files: [],
      };
      study.series.push(series);
    }

    // Add file to series
    series.files.push({
      file,
      metadata,
      instanceNumber: metadata.instanceNumber,
    });
    study.totalFiles++;
  }

  // Sort series by series number, and files by instance number
  const result = Array.from(studies.values());
  for (const study of result) {
    study.series.sort((a, b) => (a.seriesNumber ?? 0) - (b.seriesNumber ?? 0));
    for (const series of study.series) {
      series.files.sort((a, b) => (a.instanceNumber ?? 0) - (b.instanceNumber ?? 0));
    }
  }

  return result;
}

/**
 * Format DICOM date (YYYYMMDD) to ISO date string (YYYY-MM-DD)
 */
export function formatDicomDate(dicomDate: string | null): string | null {
  if (!dicomDate || dicomDate.length < 8) return null;

  const year = dicomDate.substring(0, 4);
  const month = dicomDate.substring(4, 6);
  const day = dicomDate.substring(6, 8);

  // Validate the parts are numeric
  if (!/^\d{4}$/.test(year) || !/^\d{2}$/.test(month) || !/^\d{2}$/.test(day)) {
    return null;
  }

  return `${year}-${month}-${day}`;
}

/**
 * Map DICOM modality codes to readable labels
 */
export const MODALITY_LABELS: Record<string, string> = {
  CT: 'CT Scan',
  MR: 'MRI',
  MRI: 'MRI',
  XR: 'X-Ray',
  XRAY: 'X-Ray',
  CR: 'Computed Radiography',
  DX: 'Digital X-Ray',
  US: 'Ultrasound',
  MG: 'Mammography',
  MAMMO: 'Mammography',
  PT: 'PET Scan',
  PET: 'PET Scan',
  NM: 'Nuclear Medicine',
  RF: 'Fluoroscopy',
  XA: 'Angiography',
  OT: 'Other',
  OTHER: 'Other',
};

/**
 * Database modality enum values
 */
export type DbModalityType = 'CT' | 'MRI' | 'XRAY' | 'US' | 'PET' | 'MAMMO' | 'OTHER';

/**
 * Map DICOM modality code to database enum value
 */
export function mapDicomModalityToDb(dicomModality: string | null): DbModalityType {
  if (!dicomModality) return 'OTHER';

  const code = dicomModality.toUpperCase();

  // Direct mappings for database values
  if (code === 'CT') return 'CT';
  if (code === 'MR' || code === 'MRI') return 'MRI';
  if (code === 'XR' || code === 'CR' || code === 'DX' || code === 'XRAY') return 'XRAY';
  if (code === 'US') return 'US';
  if (code === 'PT' || code === 'PET' || code === 'NM') return 'PET';
  if (code === 'MG' || code === 'MAMMO') return 'MAMMO';

  return 'OTHER';
}

/**
 * Get a human-readable modality label
 */
export function getModalityLabel(modality: string | null): string {
  if (!modality) return 'Unknown';
  return MODALITY_LABELS[modality.toUpperCase()] || modality;
}
