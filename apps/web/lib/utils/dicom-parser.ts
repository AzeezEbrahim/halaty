import { parseDicom } from 'dicom-parser';

// Shared with the worker. Lives in its own file because Turbopack rejects
// the `dicom-parser.ts → spawns worker → worker imports dicom-parser.ts`
// cycle with "Worker loader could not be created".
import { DICOM_TAGS, type DicomMetadata } from './dicom-types';

export { DICOM_TAGS, type DicomMetadata };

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
 * Parse a DICOM file and extract metadata
 */
export async function parseDicomFile(file: File): Promise<DicomMetadata | null> {
  try {
    // Verify parseDicom is available
    if (typeof parseDicom !== 'function') {
      return null;
    }

    const arrayBuffer = await file.arrayBuffer();
    const byteArray = new Uint8Array(arrayBuffer);
    const dataSet = parseDicom(byteArray);

    const getString = (tag: string): string | null => {
      try {
        const value = dataSet.string(tag);
        return value?.trim() || null;
      } catch {
        return null;
      }
    };

    // For VR US (Unsigned Short) — binary 16-bit integer (Rows, Columns, etc.)
    const getUS = (tag: string): number | null => {
      try {
        const value = dataSet.uint16(tag);
        return value ?? null;
      } catch {
        return null;
      }
    };

    // For VR IS (Integer String) — ASCII-encoded integer (InstanceNumber, SeriesNumber, etc.)
    const getIS = (tag: string): number | null => {
      try {
        const raw = dataSet.string(tag)?.trim();
        if (!raw) return null;
        const num = parseInt(raw, 10);
        return isNaN(num) ? null : num;
      } catch {
        return null;
      }
    };

    return {
      studyInstanceUid: getString(DICOM_TAGS.STUDY_INSTANCE_UID),
      studyDate: getString(DICOM_TAGS.STUDY_DATE),
      studyDescription: getString(DICOM_TAGS.STUDY_DESCRIPTION),

      seriesInstanceUid: getString(DICOM_TAGS.SERIES_INSTANCE_UID),
      seriesNumber: getIS(DICOM_TAGS.SERIES_NUMBER),
      seriesDescription: getString(DICOM_TAGS.SERIES_DESCRIPTION),

      sopInstanceUid: getString(DICOM_TAGS.SOP_INSTANCE_UID),
      sopClassUid: getString(DICOM_TAGS.SOP_CLASS_UID),
      instanceNumber: getIS(DICOM_TAGS.INSTANCE_NUMBER),

      modality: getString(DICOM_TAGS.MODALITY),
      bodyPartExamined: getString(DICOM_TAGS.BODY_PART_EXAMINED),

      patientName: getString(DICOM_TAGS.PATIENT_NAME),
      patientId: getString(DICOM_TAGS.PATIENT_ID),

      rows: getUS(DICOM_TAGS.ROWS),
      columns: getUS(DICOM_TAGS.COLUMNS),
      numberOfFrames: getIS(DICOM_TAGS.NUMBER_OF_FRAMES),
    };
  } catch (error) {
    // Expected for non-DICOM files — not an error
    console.debug('Skipping non-DICOM file:', file.name);
    return null;
  }
}

/**
 * Pure grouping helper — takes a parallel `files` array and a per-index
 * metadata map and returns the same `DicomStudyGroup[]` shape we always
 * have. Extracted so both the main-thread fallback and the worker bridge
 * end up running identical grouping logic against identical inputs.
 */
function groupByStudy(
  files: File[],
  metadataByIndex: Map<number, DicomMetadata | null>,
): DicomStudyGroup[] {
  const studies = new Map<string, DicomStudyGroup>();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (!file) continue;
    const metadata = metadataByIndex.get(i);
    if (!metadata || !metadata.studyInstanceUid) continue;

    const studyUid = metadata.studyInstanceUid;
    const seriesUid = metadata.seriesInstanceUid || 'unknown';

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

    if (!study.studyDate && metadata.studyDate) study.studyDate = metadata.studyDate;
    if (!study.studyDescription && metadata.studyDescription) study.studyDescription = metadata.studyDescription;
    if (!study.modality && metadata.modality) study.modality = metadata.modality;
    if (!study.bodyPartExamined && metadata.bodyPartExamined) study.bodyPartExamined = metadata.bodyPartExamined;
    if (!study.patientName && metadata.patientName) study.patientName = metadata.patientName;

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

    series.files.push({
      file,
      metadata,
      instanceNumber: metadata.instanceNumber,
    });
    study.totalFiles++;
  }

  const result = Array.from(studies.values());
  for (const study of result) {
    study.series.sort((a, b) => (a.seriesNumber ?? 0) - (b.seriesNumber ?? 0));
    for (const series of study.series) {
      series.files.sort((a, b) => (a.instanceNumber ?? 0) - (b.instanceNumber ?? 0));
    }
  }

  return result;
}

// ── Main-thread yielding parser ────────────────────────────────────────
// `parseDicom` runs synchronously. For a 2 000-slice study a tight `for
// await` loop blocks the main thread for tens of seconds and Chrome
// shows the "page isn't responding" dialog. The fix is simple: yield to
// the event loop every N files so the browser can paint, process clicks,
// and update the progress bar. We tried a Web Worker first — Turbopack
// in Next.js 16 chokes on `new Worker(new URL("./worker.ts", ...))` with
// "Worker loader could not be created" when the worker file imports
// anything from npm — so we landed on yielding instead. It keeps the UI
// responsive without needing the bundler to support workers.

// Yield cadence — every N files we hand control back to the event loop.
// Tuned so the longest unresponsive window is ~50ms (well under Chrome's
// 5-second "page isn't responding" threshold) without thrashing on the
// scheduler for tiny studies.
const YIELD_EVERY_N_FILES = 8;

function nextTick(): Promise<void> {
  // `scheduler.yield()` is the modern way to release the main thread
  // while staying high priority. Fall back to setTimeout(0) where it
  // isn't available (Safari, older Chrome, all Firefox today).
  const sched = (globalThis as { scheduler?: { yield?: () => Promise<void> } })
    .scheduler;
  if (sched?.yield) return sched.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * No-op for API back-compat. The previous implementation shipped a
 * `terminateDicomWorker()` export so the imaging dialog could tear down
 * a singleton worker on unmount. We no longer use a worker, but the
 * dialog still calls this — leaving it as a no-op is cheaper than
 * threading a ref-removal through the dialog.
 */
export function terminateDicomWorker() {
  /* no-op: worker-free implementation */
}

/**
 * Parse multiple DICOM files and group them by study/series.
 *
 * Runs on the main thread but yields to the event loop every
 * `YIELD_EVERY_N_FILES` so the browser can paint and process input. Pass
 * `signal` to cancel mid-scan; the resolved value is `[]` in that case
 * (matching the existing "scan failed → empty" path the dialog handles).
 */
export async function parseDicomFiles(
  files: File[],
  onProgress?: (current: number, total: number) => void,
  signal?: AbortSignal,
): Promise<DicomStudyGroup[]> {
  if (files.length === 0) return [];

  const total = files.length;
  // Emit an immediate 0/total so the <Progress> bar leaves "stuck at
  // start" before the first parse finishes.
  onProgress?.(0, total);

  const metadataByIndex = new Map<number, DicomMetadata | null>();
  for (let i = 0; i < total; i++) {
    if (signal?.aborted) return [];
    const file = files[i];
    if (!file) continue;
    metadataByIndex.set(i, await parseDicomFile(file));
    onProgress?.(i + 1, total);
    // Yield between batches of N files so the browser stays responsive.
    if ((i + 1) % YIELD_EVERY_N_FILES === 0 && i + 1 < total) {
      await nextTick();
    }
  }
  return groupByStudy(files, metadataByIndex);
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

/**
 * Result of detecting whether selected files come from a medical CD/USB
 */
export interface MediaDetectionResult {
  hasDicomDir: boolean;
  dicomdirFile: File | null;
  hasDicomFolder: boolean;
  hasViewerExe: boolean;
  hasAutorunInf: boolean;
  isMedicalDisc: boolean;
}

/**
 * Detect if the selected files look like they come from a medical CD/USB.
 * Checks for DICOMDIR, DICOM/ folder, viewer executables, and autorun.inf.
 */
export function detectMediaType(files: File[]): MediaDetectionResult {
  let hasDicomDir = false;
  let dicomdirFile: File | null = null;
  let hasDicomFolder = false;
  let hasViewerExe = false;
  let hasAutorunInf = false;

  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    const parts = path.split('/');
    const fileName = (parts[parts.length - 1] ?? '').toUpperCase();

    // DICOMDIR is always at the root level of the disc (second segment after the selected folder)
    if (fileName === 'DICOMDIR' && parts.length <= 2) {
      hasDicomDir = true;
      dicomdirFile = file;
    }
    // Check if any path segment is named DICOM
    if (parts.some(p => p.toUpperCase() === 'DICOM')) {
      hasDicomFolder = true;
    }
    // Viewer executables (common on medical CDs)
    if (fileName.endsWith('.EXE') && parts.length <= 2) {
      hasViewerExe = true;
    }
    // Autorun.inf (Windows auto-launch)
    if (fileName === 'AUTORUN.INF' && parts.length <= 2) {
      hasAutorunInf = true;
    }
  }

  // Strong signal: DICOMDIR present. Weaker: DICOM folder + viewer/autorun
  const isMedicalDisc = hasDicomDir || (hasDicomFolder && (hasViewerExe || hasAutorunInf));

  return { hasDicomDir, dicomdirFile, hasDicomFolder, hasViewerExe, hasAutorunInf, isMedicalDisc };
}

/**
 * Parse a DICOMDIR file to quickly discover studies, series, and image file references.
 * This is the "fast path" for medical CDs/USBs that include a DICOMDIR index.
 * Returns null if parsing fails or no studies are found.
 */
export async function parseDicomDir(
  dicomdirFile: File,
  allFiles: File[],
  onProgress?: (current: number, total: number) => void,
): Promise<DicomStudyGroup[] | null> {
  try {
    if (typeof parseDicom !== 'function') return null;

    const arrayBuffer = await dicomdirFile.arrayBuffer();
    const byteArray = new Uint8Array(arrayBuffer);
    const dataSet = parseDicom(byteArray);

    // Directory Record Sequence (0004,1220)
    const dirRecordSeq = dataSet.elements['x00041220'];
    if (!dirRecordSeq?.items?.length) return null;

    // Build a lookup map: normalized relative path → File
    // webkitRelativePath format: "ROOT_FOLDER/subfolder/file.dcm"
    // DICOMDIR references format: "DICOM\STUDY1\SERIES1\IM001" (backslash separated)
    // We strip the root folder from webkitRelativePath to match
    const fileMap = new Map<string, File>();
    const dicomdirPath = dicomdirFile.webkitRelativePath || dicomdirFile.name;
    const slashIdx = dicomdirPath.indexOf('/');
    const rootPrefix = slashIdx !== -1 ? dicomdirPath.substring(0, slashIdx + 1) : '';

    for (const file of allFiles) {
      const relPath = file.webkitRelativePath || file.name;
      const pathWithoutRoot = rootPrefix && relPath.startsWith(rootPrefix)
        ? relPath.substring(rootPrefix.length)
        : relPath;
      if (pathWithoutRoot) {
        fileMap.set(pathWithoutRoot.replace(/\\/g, '/').toUpperCase(), file);
      }
    }

    // Parse directory records sequentially.
    // DICOMDIR records are hierarchical: PATIENT → STUDY → SERIES → IMAGE
    // We track current context as we iterate.
    const studies = new Map<string, DicomStudyGroup>();
    let currentPatientName: string | null = null;
    let currentStudyUid: string | null = null;
    let currentSeriesUid: string | null = null;
    const totalRecords = dirRecordSeq.items.length;

    for (let i = 0; i < totalRecords; i++) {
      const item = dirRecordSeq.items[i];
      const ds = item?.dataSet;
      if (!ds) continue;

      onProgress?.(i + 1, totalRecords);

      const recordType = ds.string('x00041430')?.trim()?.toUpperCase();

      switch (recordType) {
        case 'PATIENT': {
          currentPatientName = ds.string('x00100010')?.trim() || null;
          break;
        }
        case 'STUDY': {
          currentStudyUid = ds.string(DICOM_TAGS.STUDY_INSTANCE_UID)?.trim() || null;
          if (currentStudyUid && !studies.has(currentStudyUid)) {
            studies.set(currentStudyUid, {
              studyInstanceUid: currentStudyUid,
              studyDate: ds.string(DICOM_TAGS.STUDY_DATE)?.trim() || null,
              studyDescription: ds.string(DICOM_TAGS.STUDY_DESCRIPTION)?.trim() || null,
              modality: null,
              bodyPartExamined: ds.string(DICOM_TAGS.BODY_PART_EXAMINED)?.trim() || null,
              patientName: currentPatientName,
              series: [],
              totalFiles: 0,
            });
          }
          break;
        }
        case 'SERIES': {
          currentSeriesUid = ds.string(DICOM_TAGS.SERIES_INSTANCE_UID)?.trim() || null;
          const modality = ds.string(DICOM_TAGS.MODALITY)?.trim() || null;
          const seriesNumStr = ds.string(DICOM_TAGS.SERIES_NUMBER)?.trim();
          const seriesNumber = seriesNumStr ? parseInt(seriesNumStr, 10) || null : null;

          if (currentStudyUid && currentSeriesUid) {
            const study = studies.get(currentStudyUid);
            if (study) {
              if (!study.modality && modality) study.modality = modality;
              if (!study.bodyPartExamined) {
                const bp = ds.string(DICOM_TAGS.BODY_PART_EXAMINED)?.trim();
                if (bp) study.bodyPartExamined = bp;
              }
              study.series.push({
                seriesInstanceUid: currentSeriesUid,
                seriesNumber,
                seriesDescription: ds.string(DICOM_TAGS.SERIES_DESCRIPTION)?.trim() || null,
                modality,
                files: [],
              });
            }
          }
          break;
        }
        case 'IMAGE': {
          // Referenced File ID (0004,1500) — path with backslash separators
          const refFileId = ds.string('x00041500')?.trim();
          if (!refFileId || !currentStudyUid || !currentSeriesUid) break;

          const normalizedPath = refFileId.replace(/\\/g, '/').toUpperCase();
          const file = fileMap.get(normalizedPath);
          if (!file) break;

          const study = studies.get(currentStudyUid);
          const series = study?.series.find(s => s.seriesInstanceUid === currentSeriesUid);
          if (!series || !study) break;

          const instNumStr = ds.string(DICOM_TAGS.INSTANCE_NUMBER)?.trim();
          const instanceNumber = instNumStr ? parseInt(instNumStr, 10) || null : null;

          series.files.push({
            file,
            metadata: {
              studyInstanceUid: currentStudyUid,
              studyDate: study.studyDate,
              studyDescription: study.studyDescription,
              seriesInstanceUid: currentSeriesUid,
              seriesNumber: series.seriesNumber,
              seriesDescription: series.seriesDescription,
              sopInstanceUid: ds.string(DICOM_TAGS.SOP_INSTANCE_UID)?.trim() || null,
              sopClassUid: ds.string(DICOM_TAGS.SOP_CLASS_UID)?.trim() || null,
              instanceNumber,
              modality: series.modality,
              bodyPartExamined: study.bodyPartExamined,
              patientName: study.patientName,
              patientId: null,
              rows: null,
              columns: null,
              numberOfFrames: null,
            },
            instanceNumber,
          });
          study.totalFiles++;
          break;
        }
      }
    }

    // Clean up: remove empty series/studies, sort
    const result = Array.from(studies.values()).filter(s => s.totalFiles > 0);
    for (const study of result) {
      study.series = study.series.filter(s => s.files.length > 0);
      study.series.sort((a, b) => (a.seriesNumber ?? 0) - (b.seriesNumber ?? 0));
      for (const series of study.series) {
        series.files.sort((a, b) => (a.instanceNumber ?? 0) - (b.instanceNumber ?? 0));
      }
    }

    return result.length > 0 ? result : null;
  } catch (error) {
    console.error('Failed to parse DICOMDIR:', error);
    return null;
  }
}
