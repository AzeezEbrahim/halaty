"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  IconUpload,
  IconLoader2,
  IconFolder,
  IconPhoto,
  IconCalendar,
  IconStethoscope,
  IconBodyScan,
  IconChevronLeft,
  IconRadioactive,
  IconX,
} from "@tabler/icons-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { DatePicker } from "@workspace/ui/components/date-picker";
import { Progress } from "@workspace/ui/components/progress";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { cn } from "@workspace/ui/lib/utils";
import {
  createImagingStudy,
  createImagingSeriesAndInstances,
  deleteImagingStudy,
  checkDuplicateStudyAction,
  type SeriesData,
  type DuplicateStudyInfo
} from "@/lib/actions/imaging";
import { uploadFile, deleteFile } from "@/lib/utils/file-upload";
import { checkUploadLimits } from "@/lib/actions/check-limits";
import {
  parseDicomFiles,
  parseDicomDir,
  detectMediaType,
  formatDicomDate,
  mapDicomModalityToDb,
  getModalityLabel,
  terminateDicomWorker,
  type DicomStudyGroup,
} from "@/lib/utils/dicom-parser";
import {
  IMAGING_MODALITIES,
  IMAGING_MODALITY_LABELS,
} from "@/lib/constants/imaging";
import { IMAGING_MAX_SIZE_BYTES } from "@/lib/storage/constraints";
import { useLocale } from "@/components/providers/locale-provider";

interface ImagingUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: string;
  authUserId: string;
  initialFiles?: File[] | null;
}

const MAX_SIZE = IMAGING_MAX_SIZE_BYTES;
const MODALITY_OPTIONS = IMAGING_MODALITIES.map((value) => ({
  value,
  label: IMAGING_MODALITY_LABELS[value],
}));

type UploadStep = "select" | "scanning" | "studies" | "review" | "uploading";

// Editable scan info (DICOM study = imaging scan/record in our app)
interface EditableScanInfo {
  dicomStudy: DicomStudyGroup;
  title: string;
  modality: string;
  scanDate: string;
  bodyPart: string;
  selected: boolean;
  isDuplicate: boolean;
  existingStudy: DuplicateStudyInfo | null;
  replaceExisting: boolean;
}

interface UploadProgress {
  currentScan: number;
  totalScans: number;
  currentScanTitle: string;
  currentScanProgress: number;
  uploadedFiles: number;
  totalFiles: number;
}

export function ImagingUploadDialog({
  open,
  onOpenChange,
  profileId,
  authUserId,
  initialFiles,
}: ImagingUploadDialogProps) {
  const { t } = useLocale();
  const router = useRouter();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const dropZoneRef = React.useRef<HTMLDivElement>(null);

  const [step, setStep] = React.useState<UploadStep>("select");
  const [files, setFiles] = React.useState<File[]>([]);
  const [parsedScans, setParsedScans] = React.useState<DicomStudyGroup[]>([]);
  const [editableScans, setEditableScans] = React.useState<EditableScanInfo[]>([]);
  const [scanProgress, setScanProgress] = React.useState(0);
  const [isDragging, setIsDragging] = React.useState(false);
  // `maxNewStudies = max - current` for the user's plan. Null while unfetched.
  const [planLimit, setPlanLimit] = React.useState<{ max: number; current: number; maxNew: number } | null>(null);

  // Holds the in-flight DICOM scan's AbortController so the user can
  // cancel the (worker-backed) scan and so we can abort + tear down the
  // worker when the dialog unmounts or closes mid-scan.
  const scanAbortRef = React.useRef<AbortController | null>(null);

  // Reset state when dialog closes
  const resetState = React.useCallback(() => {
    setStep("select");
    setFiles([]);
    setParsedScans([]);
    setEditableScans([]);
    setScanProgress(0);
    setIsDragging(false);
    setPlanLimit(null);
  }, []);

  const cancelScan = React.useCallback(() => {
    scanAbortRef.current?.abort();
    scanAbortRef.current = null;
  }, []);

  React.useEffect(() => {
    if (!open) {
      cancelScan();
      resetState();
    }
  }, [open, resetState, cancelScan]);

  // Tear down the worker when this component unmounts entirely (route
  // change, parent re-mount). Next scan respawns it.
  React.useEffect(() => {
    return () => {
      scanAbortRef.current?.abort();
      scanAbortRef.current = null;
      terminateDicomWorker();
    };
  }, []);

  // Handle initial files from external drag-and-drop
  React.useEffect(() => {
    if (initialFiles && initialFiles.length > 0 && open && step === "select") {
      handleFilesSelected(initialFiles);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleFilesSelected is stable, only react to initialFiles changes
  }, [initialFiles, open, step]);

  // Fetch the user's imaging plan limit when entering the studies step. Used
  // to cap how many scans the user can pick. Already-uploaded duplicates the
  // user is replacing don't count against the new-studies quota — the existing
  // record stays in place.
  React.useEffect(() => {
    if (step !== "studies") return;
    let cancelled = false;
    void (async () => {
      try {
        const result = await checkUploadLimits({
          fileSizeBytes: 0,
          recordCount: 0,
          type: "imaging",
        });
        if (cancelled) return;
        const max = result.recordUsage?.max ?? 0;
        const current = result.recordUsage?.current ?? 0;
        setPlanLimit({ max, current, maxNew: Math.max(0, max - current) });
      } catch (err) {
        console.warn("[imaging-upload] limit fetch failed:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [step]);

  const isDicomFile = (file: File): boolean => {
    const name = file.name.toLowerCase();
    if (name === "dicomdir") return false; // DICOMDIR is an index, not an image
    if (name.endsWith(".dcm") || name.endsWith(".dicom")) return true;
    if (!name.includes(".")) return true; // Extensionless files are common in DICOM
    const nonDicomExts = [
      ".jpg", ".jpeg", ".png", ".gif", ".bmp", ".tiff", ".tif", ".webp", ".svg", ".ico",
      ".pdf", ".txt", ".doc", ".docx", ".xls", ".xlsx", ".csv", ".rtf",
      ".zip", ".rar", ".7z", ".tar", ".gz",
      ".exe", ".dll", ".bat", ".cmd", ".sh", ".msi", ".com",
      ".ini", ".inf", ".cfg", ".conf", ".log",
      ".html", ".htm", ".xml", ".css", ".js", ".json",
      ".mp3", ".mp4", ".avi", ".mov", ".wav",
    ];
    return !nonDicomExts.some(ext => name.endsWith(ext));
  };

  const handleFilesSelected = async (selectedFiles: File[]) => {
    // Replace any prior in-flight scan with a fresh controller so the
    // worker can be told to stop if the user cancels or the dialog closes.
    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;

    setStep("scanning");
    setFiles(selectedFiles);
    setScanProgress(0);

    // Diagnostic timing — temporary, lets us see where the residual
    // freeze comes from in the browser console without sprinkling
    // console.logs. Remove once we've confirmed which phase is slow.
    const T0 = performance.now();
    console.time(`[imaging-scan] total (${selectedFiles.length} files)`);

    try {
      let studies: DicomStudyGroup[];

      // Detect if this looks like a medical CD/USB (check for DICOMDIR, DICOM folder, etc.)
      console.time("[imaging-scan] detectMediaType");
      const detection = detectMediaType(selectedFiles);
      console.timeEnd("[imaging-scan] detectMediaType");

      if (detection.hasDicomDir && detection.dicomdirFile) {
        // Fast path: parse DICOMDIR index for instant study discovery
        console.time("[imaging-scan] parseDicomDir");
        const dicomdirStudies = await parseDicomDir(
          detection.dicomdirFile,
          selectedFiles,
          (current, total) => setScanProgress((current / total) * 100),
        );
        console.timeEnd("[imaging-scan] parseDicomDir");

        if (controller.signal.aborted) return;

        if (dicomdirStudies && dicomdirStudies.length > 0) {
          toast.success(t("imagingUpload.medicalDiscDetected"));
          studies = dicomdirStudies;
        } else {
          // DICOMDIR parse failed or empty — fall back to regular file scan
          console.time("[imaging-scan] parseDicomFiles (fallback)");
          studies = await scanFilesRegular(selectedFiles, controller.signal);
          console.timeEnd("[imaging-scan] parseDicomFiles (fallback)");
        }
      } else {
        // No DICOMDIR — regular file-by-file scan
        if (detection.isMedicalDisc) {
          toast.info(t("imagingUpload.medicalDiscNoIndex"));
        }
        console.time("[imaging-scan] parseDicomFiles");
        studies = await scanFilesRegular(selectedFiles, controller.signal);
        console.timeEnd("[imaging-scan] parseDicomFiles");
      }

      if (controller.signal.aborted) return;

      if (studies.length === 0) {
        toast.error(t("imagingUpload.parseError"));
        setStep("select");
        setFiles([]);
        return;
      }

      // Create editable info for each scan and check for duplicates
      console.time(`[imaging-scan] dup-check (${studies.length} studies)`);
      const newEditableScans: EditableScanInfo[] = [];
      let duplicateCount = 0;

      for (const dicomStudy of studies) {
        const detectedModality = mapDicomModalityToDb(dicomStudy.modality);
        const existingStudy = await checkDuplicateStudyAction(profileId, dicomStudy.studyInstanceUid);
        const isDuplicate = existingStudy !== null;
        if (isDuplicate) duplicateCount++;

        newEditableScans.push({
          dicomStudy,
          title: dicomStudy.studyDescription || `${getModalityLabel(detectedModality)} Scan`,
          modality: detectedModality,
          scanDate: formatDicomDate(dicomStudy.studyDate) || "",
          bodyPart: dicomStudy.bodyPartExamined || "",
          selected: true,
          isDuplicate,
          existingStudy,
          replaceExisting: false,
        });
      }
      console.timeEnd(`[imaging-scan] dup-check (${studies.length} studies)`);

      if (duplicateCount > 0) {
        toast.warning(
          duplicateCount === 1
            ? t("imagingUpload.scansExist").replace("{count}", String(duplicateCount))
            : t("imagingUpload.scansExistPlural").replace("{count}", String(duplicateCount))
        );
      }

      console.time("[imaging-scan] state commit");
      setParsedScans(studies);
      setEditableScans(newEditableScans);

      if (studies.length === 1) {
        setStep("review");
      } else {
        setStep("studies");
        toast.success(t("imagingUpload.foundScans").replace("{count}", String(studies.length)));
      }
      console.timeEnd("[imaging-scan] state commit");
    } catch (error) {
      console.error("Error parsing DICOM files:", error);
      toast.error(t("imagingUpload.scanFailed"));
      setStep("select");
      setFiles([]);
    } finally {
      console.timeEnd(`[imaging-scan] total (${selectedFiles.length} files)`);
      console.log(
        `[imaging-scan] total elapsed: ${Math.round(performance.now() - T0)}ms`,
      );
      // Release the controller — keep it alive only while a scan is in
      // flight so the unmount cleanup can no-op once we're done.
      if (scanAbortRef.current === controller) {
        scanAbortRef.current = null;
      }
    }
  };

  /** Regular scan: filter for DICOM files then parse each one individually */
  const scanFilesRegular = async (
    selectedFiles: File[],
    signal?: AbortSignal,
  ): Promise<DicomStudyGroup[]> => {
    const potentialDicomFiles = selectedFiles.filter(f => isDicomFile(f) && f.size <= MAX_SIZE);
    if (potentialDicomFiles.length === 0) return [];

    return parseDicomFiles(
      potentialDicomFiles,
      (current, total) => {
        setScanProgress(total > 0 ? (current / total) * 100 : 0);
      },
      signal,
    );
  };

  // Drag and drop handlers
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!dropZoneRef.current?.contains(e.relatedTarget as Node)) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const items = e.dataTransfer.items;
    const droppedFiles: File[] = [];

    const getFilesFromEntry = async (entry: FileSystemEntry): Promise<File[]> => {
      if (entry.isFile) {
        return new Promise((resolve) => {
          (entry as FileSystemFileEntry).file((file) => resolve([file]), () => resolve([]));
        });
      } else if (entry.isDirectory) {
        const dirReader = (entry as FileSystemDirectoryEntry).createReader();
        const allEntries: FileSystemEntry[] = [];

        const readAllEntries = async (): Promise<FileSystemEntry[]> => {
          return new Promise((resolve) => {
            const readBatch = () => {
              dirReader.readEntries((entries) => {
                if (entries.length === 0) {
                  resolve(allEntries);
                } else {
                  allEntries.push(...entries);
                  readBatch();
                }
              }, () => resolve(allEntries));
            };
            readBatch();
          });
        };

        const entries = await readAllEntries();
        const nestedFiles = await Promise.all(entries.map(getFilesFromEntry));
        return nestedFiles.flat();
      }
      return [];
    };

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item?.kind === "file") {
        const entry = item.webkitGetAsEntry?.();
        if (entry) {
          const entryFiles = await getFilesFromEntry(entry);
          droppedFiles.push(...entryFiles);
        } else {
          const file = item.getAsFile();
          if (file) droppedFiles.push(file);
        }
      }
    }

    if (droppedFiles.length > 0) {
      handleFilesSelected(droppedFiles);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputFiles = Array.from(e.target.files ?? []);
    if (inputFiles.length > 0) {
      handleFilesSelected(inputFiles);
    }
  };

  const toggleScanSelection = (index: number) => {
    setEditableScans(prev =>
      prev.map((s, i) => (i === index ? { ...s, selected: !s.selected } : s)),
    );
  };

  const toggleReplaceExisting = (index: number) => {
    setEditableScans(prev =>
      prev.map((s, i) => i === index ? { ...s, replaceExisting: !s.replaceExisting } : s)
    );
  };

  const updateScanInfo = (index: number, field: keyof EditableScanInfo, value: string) => {
    setEditableScans(prev =>
      prev.map((s, i) => i === index ? { ...s, [field]: value } : s)
    );
  };

  const selectedScans = editableScans.filter((s) => s.selected);

  // Server actions return errors in English. For the few error messages users
  // hit often, pattern-match here and substitute the translated version. For
  // anything we don't recognize we pass the raw message through unchanged.
  const translateServerError = React.useCallback(
    (msg: string): string => {
      const limitMatch = msg.match(/Imaging study limit reached \((\d+)\/(\d+)\)/);
      if (limitMatch) {
        return t("overLimit.imaging.description")
          .replace("{current}", limitMatch[1]!)
          .replace("{max}", limitMatch[2]!);
      }
      return msg;
    },
    [t],
  );

  const handleProceedToUpload = () => {
    if (selectedScans.length === 0) {
      toast.error(t("imagingUpload.selectAtLeast"));
      return;
    }
    setStep("review");
  };

  const handleUploadAll = async () => {
    if (selectedScans.length === 0) return;

    // Pre-flight limit check: count new scans (excluding skipped duplicates)
    const newScans = selectedScans.filter((s) => !s.isDuplicate || s.replaceExisting);
    const newRecordCount = newScans.filter((s) => !s.isDuplicate).length;
    const actualBytes = newScans.reduce((sum, scan) =>
      sum + scan.dicomStudy.series.reduce((seriesSum, series) =>
        seriesSum + series.files.reduce((fileSum, fileInfo) => fileSum + fileInfo.file.size, 0), 0), 0);

    if (newRecordCount > 0 || actualBytes > 0) {
      const limitCheck = await checkUploadLimits({
        fileSizeBytes: actualBytes,
        recordCount: newRecordCount,
        type: 'imaging',
      });

      if (!limitCheck.canUpload) {
        toast.error(translateServerError(limitCheck.reason ?? t("imagingUpload.uploadFailed")));
        return;
      }
    }

    // Snapshot the scans so the per-scan async work is independent of any
    // dialog state changes. Each scan becomes its own background promise:
    // it enqueues all its files into the queue (so the toast shows it as
    // either uploading or "Queued · N files" depending on what slots are
    // free), waits for them to settle, then creates the DB rows. With every
    // scan enqueued upfront, the user sees ALL scans in the toast at once
    // — the queue's MAX_CONCURRENT=3 naturally serializes which one is
    // actually uploading vs sitting in the pending row.
    const scansToProcess = selectedScans.slice();

    // Pre-flight: delete duplicates the user opted to replace. Done upfront
    // so each scan's enqueue can use the same path scheme without conflict.
    const deletionFailures: string[] = [];
    for (const scan of scansToProcess) {
      if (scan.isDuplicate && scan.replaceExisting && scan.existingStudy) {
        const deleteResult = await deleteImagingStudy(scan.existingStudy.id);
        if (!deleteResult.success) {
          deletionFailures.push(scan.existingStudy.title);
        }
      }
    }
    for (const title of deletionFailures) {
      toast.error(`Could not replace "${title}". Skipping.`);
    }

    type ScanOutcome =
      | { kind: "success"; replaced: boolean }
      | { kind: "skipped" }
      | { kind: "cancelled" }
      | { kind: "error"; message: string };

    const scanWork = scansToProcess.map(async (scanInfo, scanIdx): Promise<ScanOutcome> => {
      const { dicomStudy, title, modality, scanDate, bodyPart, isDuplicate, existingStudy, replaceExisting } = scanInfo;

      if (isDuplicate && !replaceExisting) {
        return { kind: "skipped" };
      }
      // If we tried and failed to delete the existing dup row above, skip this scan.
      if (isDuplicate && replaceExisting && existingStudy && deletionFailures.includes(existingStudy.title)) {
        return { kind: "error", message: `${title}: could not replace existing` };
      }

      // Stagger the timestamp per scan so basePath / groupId are always unique
      // even when scansToProcess.map fires within the same millisecond.
      const timestamp = Date.now() + scanIdx;
      const basePath = `${authUserId}/${profileId}/imaging/${timestamp}_${scanIdx}`;
      const groupId = `study-${dicomStudy.studyInstanceUid}-${timestamp}`;
      const totalFilesInScan = dicomStudy.totalFiles;
      const totalBytesInScan = dicomStudy.series.reduce(
        (sum, s) => sum + s.files.reduce((fSum, f) => fSum + f.file.size, 0),
        0,
      );

      // Enqueue every file in this scan, collect promises. The queue runs
      // them concurrently up to its global MAX_CONCURRENT — files from this
      // scan compete fairly with files from sibling scans.
      type FileWork = { key: string; result: Awaited<ReturnType<typeof uploadFile>> };
      const filePromises: Promise<FileWork>[] = [];
      for (const series of dicomStudy.series) {
        for (const fileInfo of series.files) {
          const sanitizedName = fileInfo.file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
          const filePath = `${basePath}/${series.seriesNumber ?? 1}/${sanitizedName}`;
          const key = `${fileInfo.metadata.seriesInstanceUid}/${fileInfo.metadata.sopInstanceUid || fileInfo.file.name}`;
          filePromises.push(
            uploadFile(
              fileInfo.file,
              "imaging",
              filePath,
              undefined,
              "application/octet-stream",
              {
                groupId,
                groupLabel: title,
                groupExpectedFiles: totalFilesInScan,
                groupExpectedBytes: totalBytesInScan,
              },
            ).then((result) => ({ key, result })),
          );
        }
      }

      const results = await Promise.all(filePromises);

      const uploadedPaths = new Map<string, string>();
      let cancelledCount = 0;
      let failedCount = 0;
      for (const { key, result } of results) {
        if (result.success && result.path) {
          uploadedPaths.set(key, result.path);
        } else if (result.error === "cancelled") {
          cancelledCount++;
        } else {
          failedCount++;
        }
      }

      // ANY cancel inside this scan = treat the whole scan as cancelled.
      // Cancel propagates from the toast: the user clicked Cancel, so
      // creating a partial study with the files that already finished
      // (e.g. 600/1050 instances) is the wrong behavior — they expect
      // nothing to land. Best-effort clean up any orphan files that
      // already made it to storage so we don't leak quota either.
      if (cancelledCount > 0) {
        if (uploadedPaths.size > 0) {
          await Promise.all(
            Array.from(uploadedPaths.values()).map((p) =>
              deleteFile("imaging", p).catch(() => undefined),
            ),
          );
        }
        return { kind: "cancelled" };
      }
      // No file succeeded → don't create an empty study.
      if (uploadedPaths.size === 0) {
        return { kind: "error", message: `${title}: ${failedCount} files failed` };
      }

      const formData = new FormData();
      formData.set("profileId", profileId);
      formData.set("title", title);
      formData.set("studyInstanceUid", dicomStudy.studyInstanceUid);
      formData.set("modality", modality);
      formData.set("folderPath", basePath);
      if (scanDate) formData.set("studyDate", scanDate);
      if (bodyPart) formData.set("bodyPart", bodyPart);

      let scanResult = await createImagingStudy(null, formData);

      if (!scanResult.success && scanResult.error?._form?.[0]?.includes("already exists")) {
        const existingCheck = await checkDuplicateStudyAction(profileId, dicomStudy.studyInstanceUid);
        if (existingCheck) {
          const delResult = await deleteImagingStudy(existingCheck.id);
          if (delResult.success) {
            scanResult = await createImagingStudy(null, formData);
          }
        }
      }

      if (!scanResult.success) {
        const err = scanResult.error;
        const errorMsg = err?._form?.[0]
          || Object.values(err || {}).flat().join(", ")
          || "Unknown error";
        console.error(`Failed to create scan: ${title}`, errorMsg, scanResult);
        return { kind: "error", message: `${title}: ${translateServerError(errorMsg)}` };
      }
      if (!scanResult.data) {
        return { kind: "error", message: `${title}: no data returned` };
      }

      const seriesData: SeriesData[] = dicomStudy.series.map((series) => ({
        seriesInstanceUid: series.seriesInstanceUid,
        seriesNumber: series.seriesNumber,
        seriesDescription: series.seriesDescription,
        modality,
        instances: series.files
          .map((fileInfo) => {
            const key = `${fileInfo.metadata.seriesInstanceUid}/${fileInfo.metadata.sopInstanceUid || fileInfo.file.name}`;
            const filePath = uploadedPaths.get(key);
            if (!filePath) return null;
            return {
              sopInstanceUid: fileInfo.metadata.sopInstanceUid || `${Date.now()}.${Math.random()}`,
              sopClassUid: fileInfo.metadata.sopClassUid,
              instanceNumber: fileInfo.instanceNumber,
              filePath,
              width: fileInfo.metadata.columns,
              height: fileInfo.metadata.rows,
            };
          })
          .filter((i): i is NonNullable<typeof i> => i !== null),
      }));

      const seriesResult = await createImagingSeriesAndInstances(scanResult.data.studyId, seriesData);
      if (!seriesResult.success) {
        const errorMsg = seriesResult.error?._form?.[0] ?? "Failed to create series/instances";
        return { kind: "error", message: `${title}: ${errorMsg}` };
      }

      // Per-scan success toast — fires the moment THIS scan finishes, not
      // after the entire batch. Lets the user see early wins.
      toast.success(t("imagingUpload.uploadSuccess").replace("{count}", title));

      return { kind: "success", replaced: !!(isDuplicate && replaceExisting) };
    });

    // Close the dialog right after enqueueing — the per-scan promises run in
    // detached closures. Toast shows live progress; per-scan success/error
    // toasts fire as each completes.
    onOpenChange(false);

    const outcomes = await Promise.allSettled(scanWork);

    let successCount = 0;
    let skippedCount = 0;
    let replacedCount = 0;
    const errorMessages: string[] = [];
    for (const o of outcomes) {
      if (o.status === "fulfilled") {
        if (o.value.kind === "success") {
          successCount++;
          if (o.value.replaced) replacedCount++;
        } else if (o.value.kind === "skipped") {
          skippedCount++;
        } else if (o.value.kind === "error") {
          errorMessages.push(o.value.message);
        }
      } else {
        const msg = o.reason instanceof Error ? o.reason.message : String(o.reason);
        errorMessages.push(msg);
      }
    }

    for (const msg of errorMessages) toast.error(msg);
    if (successCount === 0 && skippedCount > 0 && errorMessages.length === 0) {
      toast.info(
        skippedCount === 1
          ? t("imagingUpload.allSkipped").replace("{count}", String(skippedCount))
          : t("imagingUpload.allSkippedPlural").replace("{count}", String(skippedCount)),
      );
    }
    void replacedCount; // silenced — already part of per-scan success toast

    // Pull the freshly-created imaging studies into the page (server actions
    // already revalidate paths, so this is mostly a safety net for cases the
    // user is still on /dashboard/imaging when the last scan finishes).
    router.refresh();
  };

  // With the background upload queue, closing the dialog mid-upload is safe —
  // the queue keeps running. So both the in-footer Cancel button and the
  // Sheet's own backdrop/Escape close just close the sheet without prompting.
  const handleClose = () => {
    onOpenChange(false);
  };

  const getScanModalities = (dicomStudy: DicomStudyGroup): string[] => {
    const modalities = new Set<string>();
    dicomStudy.series.forEach(s => {
      if (s.modality) modalities.add(s.modality);
    });
    if (dicomStudy.modality) modalities.add(dicomStudy.modality);
    return Array.from(modalities);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={handleClose}>
        <SheetContent side="right" className="sm:max-w-xl w-full p-0 flex flex-col h-full overflow-hidden">
          <SheetHeader className="px-6 pt-6 pb-4 border-b bg-muted/30 flex-shrink-0">
            <SheetTitle className="flex items-center gap-2 text-lg">
              <div className="flex items-center justify-center h-9 w-9 rounded-full bg-primary/10">
                <IconRadioactive className="h-5 w-5 text-primary" />
              </div>
              {t("imagingUpload.title")}
            </SheetTitle>
            <SheetDescription>
              {step === "select" && t("imagingUpload.dropFiles")}
              {step === "scanning" && t("imagingUpload.scanning")}
              {step === "studies" && t("imagingUpload.foundScans").replace("{count}", String(parsedScans.length))}
              {step === "review" && t("imagingUpload.reviewDetails")}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {/* Step 1: Drop Zone */}
            {step === "select" && (
              <div
                ref={dropZoneRef}
                className={cn(
                  "border-2 border-dashed rounded-lg p-10 text-center transition-all cursor-pointer",
                  isDragging
                    ? "border-primary bg-primary/5"
                    : "border-muted-foreground/25 hover:border-primary/50"
                )}
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  {...({ webkitdirectory: "true", directory: "true" } as React.InputHTMLAttributes<HTMLInputElement>)}
                  onChange={handleFileInputChange}
                  className="hidden"
                />
                <IconFolder className={cn(
                  "h-12 w-12 mx-auto transition-colors",
                  isDragging ? "text-primary" : "text-muted-foreground"
                )} />
                <p className="mt-4 text-base font-medium">
                  {isDragging ? t("imagingUpload.dropHere") : t("imagingUpload.dropOrBrowse")}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("imagingUpload.clickToBrowse")}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  {t("imagingUpload.dicomSupported")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground/70">
                  {t("imagingUpload.supportsMedia")}
                </p>
              </div>
            )}

            {/* Step 2: Scanning */}
            {step === "scanning" && (
              <div className="py-8 space-y-4">
                <div className="flex items-center justify-center">
                  <IconLoader2 className="h-10 w-10 text-primary animate-spin" />
                </div>
                <div className="text-center">
                  <p className="font-medium">{t("imagingUpload.scanningFiles").replace("{count}", String(files.length))}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {t("imagingUpload.detectingMetadata")}
                  </p>
                </div>
                <Progress value={scanProgress} className="h-1" />
                <div className="flex justify-center pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      cancelScan();
                      setStep("select");
                      setFiles([]);
                      setScanProgress(0);
                    }}
                  >
                    {t("imagingUpload.cancel")}
                  </Button>
                </div>
              </div>
            )}

            {/* Step 3: Scan Selection (when multiple scans found) */}
            {step === "studies" && (
              <div className="flex flex-col h-full space-y-2">
                {planLimit && editableScans.filter((s) => !s.isDuplicate).length > planLimit.maxNew && (
                  <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
                    {t("overLimit.imaging.description")
                      .replace("{current}", String(planLimit.current))
                      .replace("{max}", String(planLimit.max))}
                  </div>
                )}
                {editableScans.map((scanInfo, index) => {
                  const modalities = getScanModalities(scanInfo.dicomStudy);
                  return (
                    <div
                      key={scanInfo.dicomStudy.studyInstanceUid}
                      role="button"
                      tabIndex={0}
                      aria-pressed={scanInfo.selected}
                      onClick={() => toggleScanSelection(index)}
                      onKeyDown={(e) => {
                        if (e.key === " " || e.key === "Enter") {
                          e.preventDefault();
                          toggleScanSelection(index);
                        }
                      }}
                      className={cn(
                        "flex items-start gap-3 p-3 rounded-lg border transition-colors cursor-pointer select-none",
                        "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        scanInfo.isDuplicate && "border-amber-500/50 bg-amber-500/5",
                        !scanInfo.isDuplicate && scanInfo.selected && "border-primary/50 bg-primary/5",
                        !scanInfo.isDuplicate && !scanInfo.selected && "border-border hover:border-primary/30"
                      )}
                    >
                      <Checkbox
                        id={`scan-${index}`}
                        checked={scanInfo.selected}
                        onCheckedChange={() => toggleScanSelection(index)}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1 pointer-events-none"
                        tabIndex={-1}
                        aria-hidden
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-sm flex items-center gap-2">
                            {scanInfo.title}
                            {scanInfo.isDuplicate && (
                              <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600">
                                {t("imagingUpload.duplicate")}
                              </span>
                            )}
                          </span>
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <IconPhoto className="h-3 w-3" />
                            {scanInfo.dicomStudy.totalFiles}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <IconCalendar className="h-3 w-3" />
                            {scanInfo.scanDate || t("imagingUpload.unknownDate")}
                          </span>
                          <span className="flex items-center gap-1">
                            <IconStethoscope className="h-3 w-3" />
                            {modalities.join(", ") || t("imagingUpload.unknown")}
                          </span>
                          {scanInfo.bodyPart && (
                            <span className="flex items-center gap-1">
                              <IconBodyScan className="h-3 w-3" />
                              {scanInfo.bodyPart}
                            </span>
                          )}
                        </div>
                        {scanInfo.isDuplicate && scanInfo.existingStudy && (
                          <div
                            className="mt-2 p-2 rounded bg-muted/50 text-xs"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <p className="text-muted-foreground">
                              {t("imagingUpload.alreadyUploaded").replace("{title}", scanInfo.existingStudy.title)}
                              {scanInfo.existingStudy.study_date && ` on ${new Date(scanInfo.existingStudy.study_date).toLocaleDateString()}`}
                            </p>
                            <div className="flex items-center gap-2 mt-1.5">
                              <Checkbox
                                id={`replace-${index}`}
                                checked={scanInfo.replaceExisting}
                                onCheckedChange={() => toggleReplaceExisting(index)}
                                className="h-4 w-4"
                              />
                              <label htmlFor={`replace-${index}`} className="text-xs cursor-pointer">
                                {t("imagingUpload.replaceExisting")}
                              </label>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Step 4: Review (edit details before upload) */}
            {step === "review" && selectedScans.length > 0 && (
              <div className="flex flex-col h-full">
                <div className="flex-1 space-y-4">
                  {selectedScans.map((scanInfo, idx) => {
                    const originalIndex = editableScans.findIndex(
                      (s) => s.dicomStudy.studyInstanceUid === scanInfo.dicomStudy.studyInstanceUid
                    );
                    const modalities = getScanModalities(scanInfo.dicomStudy);

                    return (
                      <div
                        key={scanInfo.dicomStudy.studyInstanceUid}
                        className="p-4 rounded-lg border space-y-3"
                      >
                        {selectedScans.length > 1 && (
                          <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                            <span className="flex items-center justify-center w-5 h-5 rounded-full bg-primary/10 text-primary text-xs">
                              {idx + 1}
                            </span>
                            {t("imagingUpload.scanOf").replace("{current}", String(idx + 1)).replace("{total}", String(selectedScans.length))}
                          </div>
                        )}

                        {/* Info row */}
                        <div className="flex items-center gap-4 text-xs text-muted-foreground bg-muted/50 rounded px-3 py-2">
                          <span className="flex items-center gap-1">
                            <IconPhoto className="h-3 w-3" />
                            {scanInfo.dicomStudy.totalFiles} {t("imagingUpload.images")}
                          </span>
                          <span className="flex items-center gap-1">
                            <IconStethoscope className="h-3 w-3" />
                            {modalities.join(", ")}
                          </span>
                        </div>

                        {/* Editable fields */}
                        <div className="space-y-3">
                          <div className="space-y-1">
                            <Label className="text-xs">{t("imagingUpload.titleLabel")}</Label>
                            <Input
                              value={scanInfo.title}
                              onChange={(e) => updateScanInfo(originalIndex, "title", e.target.value)}
                              placeholder={t("imagingUpload.titlePlaceholder")}
                            />
                          </div>

                          <div className="grid gap-3 sm:grid-cols-3">
                            <div className="space-y-1">
                              <Label className="text-xs">{t("imagingUpload.modalityLabel")}</Label>
                              <Select
                                value={scanInfo.modality}
                                onValueChange={(v) => updateScanInfo(originalIndex, "modality", v)}
                              >
                                <SelectTrigger className="h-9">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {MODALITY_OPTIONS.map((m) => (
                                    <SelectItem key={m.value} value={m.value}>
                                      {m.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="space-y-1">
                              <Label className="text-xs">{t("imagingUpload.dateLabel")}</Label>
                              <DatePicker
                                value={scanInfo.scanDate}
                                onChange={(value) => updateScanInfo(originalIndex, "scanDate", value)}
                                placeholder={t("imagingEdit.selectDate")}
                                className="h-9 w-full"
                              />
                            </div>

                            <div className="space-y-1">
                              <Label className="text-xs">{t("imagingUpload.bodyPartLabel")}</Label>
                              <Input
                                value={scanInfo.bodyPart}
                                onChange={(e) => updateScanInfo(originalIndex, "bodyPart", e.target.value)}
                                placeholder={t("imagingUpload.bodyPartPlaceholder")}
                                className="h-9"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          </div>

          {/* Footer */}
          {(step === "select" || step === "studies" || step === "review") && (
            <SheetFooter className="px-6 py-4 border-t bg-muted/30 flex-shrink-0">
              <div className="flex gap-3 w-full items-center justify-between">
                {step === "studies" && (
                  <span className="text-sm text-muted-foreground">
                    {selectedScans.length} {t("imagingUpload.of")} {editableScans.length} {t("imagingUpload.selected")}
                  </span>
                )}
                {step === "review" && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setStep(parsedScans.length > 1 ? "studies" : "select")}
                  >
                    <IconChevronLeft className="h-4 w-4 me-1 rtl:rotate-180" />
                    {parsedScans.length > 1
                      ? t("imagingUpload.backToScanList")
                      : t("common.back")}
                  </Button>
                )}
                <div className="flex gap-3 ms-auto">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleClose}
                  >
                    {t("imagingUpload.cancel")}
                  </Button>
                  {step === "studies" && (
                    <Button
                      onClick={handleProceedToUpload}
                      disabled={
                        selectedScans.length === 0 ||
                        (planLimit !== null &&
                          selectedScans.filter((s) => !s.isDuplicate).length > planLimit.maxNew)
                      }
                    >
                      {t("imagingUpload.continue")}
                    </Button>
                  )}
                  {step === "review" && (
                    <Button
                      onClick={handleUploadAll}
                      disabled={selectedScans.some((s) => !s.title.trim())}
                    >
                      <IconUpload className="me-2 h-4 w-4" />
                      {selectedScans.length === 1
                        ? t("imagingUpload.uploadScans").replace("{count}", String(selectedScans.length))
                        : t("imagingUpload.uploadScansPlural").replace("{count}", String(selectedScans.length))}
                    </Button>
                  )}
                </div>
              </div>
            </SheetFooter>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
