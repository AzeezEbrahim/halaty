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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { cn } from "@workspace/ui/lib/utils";
import {
  createImagingStudy,
  createImagingSeriesAndInstances,
  deleteImagingStudy,
  checkDuplicateStudyAction,
  type SeriesData,
  type DuplicateStudyInfo
} from "@/lib/actions/imaging";
import { uploadFile } from "@/lib/utils/file-upload";
import { checkUploadLimits } from "@/lib/actions/check-limits";
import {
  parseDicomFiles,
  parseDicomDir,
  detectMediaType,
  formatDicomDate,
  mapDicomModalityToDb,
  getModalityLabel,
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
  const [uploadProgress, setUploadProgress] = React.useState<UploadProgress | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = React.useState(false);
  const [isAborting, setIsAborting] = React.useState(false);
  const abortRef = React.useRef(false);

  // Reset state when dialog closes
  const resetState = React.useCallback(() => {
    setStep("select");
    setFiles([]);
    setParsedScans([]);
    setEditableScans([]);
    setScanProgress(0);
    setIsDragging(false);
    setUploadProgress(null);
    setShowCancelConfirm(false);
    setIsAborting(false);
    abortRef.current = false;
  }, []);

  React.useEffect(() => {
    if (!open) {
      resetState();
    }
  }, [open, resetState]);

  // Handle initial files from external drag-and-drop
  React.useEffect(() => {
    if (initialFiles && initialFiles.length > 0 && open && step === "select") {
      handleFilesSelected(initialFiles);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleFilesSelected is stable, only react to initialFiles changes
  }, [initialFiles, open, step]);

  // Prevent navigation during upload
  React.useEffect(() => {
    if (step !== "uploading") return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "Upload in progress. Are you sure you want to leave?";
      return e.returnValue;
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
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
    setStep("scanning");
    setFiles(selectedFiles);
    setScanProgress(0);

    try {
      let studies: DicomStudyGroup[];

      // Detect if this looks like a medical CD/USB (check for DICOMDIR, DICOM folder, etc.)
      const detection = detectMediaType(selectedFiles);

      if (detection.hasDicomDir && detection.dicomdirFile) {
        // Fast path: parse DICOMDIR index for instant study discovery
        const dicomdirStudies = await parseDicomDir(
          detection.dicomdirFile,
          selectedFiles,
          (current, total) => setScanProgress((current / total) * 100),
        );

        if (dicomdirStudies && dicomdirStudies.length > 0) {
          toast.success(t("imagingUpload.medicalDiscDetected"));
          studies = dicomdirStudies;
        } else {
          // DICOMDIR parse failed or empty — fall back to regular file scan
          studies = await scanFilesRegular(selectedFiles);
        }
      } else {
        // No DICOMDIR — regular file-by-file scan
        if (detection.isMedicalDisc) {
          toast.info(t("imagingUpload.medicalDiscNoIndex"));
        }
        studies = await scanFilesRegular(selectedFiles);
      }

      if (studies.length === 0) {
        toast.error(t("imagingUpload.parseError"));
        setStep("select");
        setFiles([]);
        return;
      }

      // Create editable info for each scan and check for duplicates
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

      if (duplicateCount > 0) {
        toast.warning(
          duplicateCount === 1
            ? t("imagingUpload.scansExist").replace("{count}", String(duplicateCount))
            : t("imagingUpload.scansExistPlural").replace("{count}", String(duplicateCount))
        );
      }

      setParsedScans(studies);
      setEditableScans(newEditableScans);

      if (studies.length === 1) {
        setStep("review");
      } else {
        setStep("studies");
        toast.success(t("imagingUpload.foundScans").replace("{count}", String(studies.length)));
      }
    } catch (error) {
      console.error("Error parsing DICOM files:", error);
      toast.error(t("imagingUpload.scanFailed"));
      setStep("select");
      setFiles([]);
    }
  };

  /** Regular scan: filter for DICOM files then parse each one individually */
  const scanFilesRegular = async (selectedFiles: File[]): Promise<DicomStudyGroup[]> => {
    const potentialDicomFiles = selectedFiles.filter(f => isDicomFile(f) && f.size <= MAX_SIZE);
    if (potentialDicomFiles.length === 0) return [];

    return parseDicomFiles(potentialDicomFiles, (current, total) => {
      setScanProgress((current / total) * 100);
    });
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
      prev.map((s, i) => i === index ? { ...s, selected: !s.selected } : s)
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
    // Use actual file sizes instead of estimating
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
        toast.error(limitCheck.reason ?? t("imagingUpload.uploadFailed"));
        return;
      }
    }

    setStep("uploading");
    abortRef.current = false;

    let successCount = 0;
    let skippedCount = 0;
    let replacedCount = 0;

    // Calculate total files
    const totalFiles = selectedScans.reduce((sum, scan) => {
      if (scan.isDuplicate && !scan.replaceExisting) return sum;
      return sum + scan.dicomStudy.totalFiles;
    }, 0);

    let uploadedFilesTotal = 0;

    for (let scanIdx = 0; scanIdx < selectedScans.length; scanIdx++) {
      if (abortRef.current) break;

      const scanInfo = selectedScans[scanIdx]!;
      const { dicomStudy, title, modality, scanDate, bodyPart, isDuplicate, existingStudy, replaceExisting } = scanInfo;

      // Skip duplicates that user chose not to replace
      if (isDuplicate && !replaceExisting) {
        skippedCount++;
        continue;
      }

      // Update progress
      setUploadProgress({
        currentScan: scanIdx + 1,
        totalScans: selectedScans.length,
        currentScanTitle: title,
        currentScanProgress: 0,
        uploadedFiles: uploadedFilesTotal,
        totalFiles,
      });

      // If replacing, delete the existing study first
      if (isDuplicate && replaceExisting && existingStudy) {
        const deleteResult = await deleteImagingStudy(existingStudy.id);
        if (!deleteResult.success) {
          console.error(`Failed to delete existing scan: ${existingStudy.title}`);
          toast.error(`Could not replace "${existingStudy.title}". Skipping.`);
          continue;
        }
      }

      if (abortRef.current) break;

      const timestamp = Date.now();
      const basePath = `${authUserId}/${profileId}/imaging/${timestamp}_${scanIdx}`;
      const uploadedPaths = new Map<string, string>();
      let uploadedCount = 0;
      const totalFilesInScan = dicomStudy.totalFiles;

      // Upload all files for this scan
      let abortedDuringFiles = false;
      for (const series of dicomStudy.series) {
        if (abortRef.current) {
          abortedDuringFiles = true;
          break;
        }
        for (const fileInfo of series.files) {
          if (abortRef.current) {
            abortedDuringFiles = true;
            break;
          }

          const sanitizedName = fileInfo.file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
          const filePath = `${basePath}/${series.seriesNumber ?? 1}/${sanitizedName}`;

          const result = await uploadFile(
            fileInfo.file,
            "imaging",
            filePath,
            undefined,
            'application/octet-stream'
          );

          if (result.success && result.path) {
            const key = `${fileInfo.metadata.seriesInstanceUid}/${fileInfo.metadata.sopInstanceUid || fileInfo.file.name}`;
            uploadedPaths.set(key, result.path);
          }
          uploadedCount++;
          uploadedFilesTotal++;

          // Update progress
          const scanProgress = (uploadedCount / totalFilesInScan) * 100;
          setUploadProgress(prev => prev ? {
            ...prev,
            currentScanProgress: scanProgress,
            uploadedFiles: uploadedFilesTotal,
          } : null);
        }
        if (abortedDuringFiles) break;
      }

      if (abortedDuringFiles) break;

      // Create imaging record
      const formData = new FormData();
      formData.set("profileId", profileId);
      formData.set("title", title);
      formData.set("studyInstanceUid", dicomStudy.studyInstanceUid);
      formData.set("modality", modality);
      formData.set("folderPath", basePath);
      if (scanDate) formData.set("studyDate", scanDate);
      if (bodyPart) formData.set("bodyPart", bodyPart);

      let scanResult = await createImagingStudy(null, formData);

      // If insert failed due to duplicate, auto-delete old and retry
      if (!scanResult.success && scanResult.error?._form?.[0]?.includes('already exists')) {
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
          || Object.values(err || {}).flat().join(', ')
          || 'Unknown error';
        console.error(`Failed to create scan: ${title}`, errorMsg, scanResult);
        toast.error(`${title}: ${errorMsg}`);
        continue;
      }

      if (!scanResult.data) {
        console.error(`Failed to create scan: ${title}`, 'No data returned', scanResult);
        toast.error(`${title}: No data returned`);
        continue;
      }

      // Create series and instances
      const seriesData: SeriesData[] = dicomStudy.series.map((series) => ({
        seriesInstanceUid: series.seriesInstanceUid,
        seriesNumber: series.seriesNumber,
        seriesDescription: series.seriesDescription,
        modality: modality,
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
        const errorMsg = seriesResult.error?._form?.[0] ?? 'Failed to create series/instances';
        console.error(`Failed to create series for: ${title}`, errorMsg);
        toast.error(`${title}: ${errorMsg}`);
        continue;
      }
      successCount++;
      if (isDuplicate && replaceExisting) {
        replacedCount++;
      }

      if (abortRef.current) break;
    }

    // Handle completion
    if (abortRef.current) {
      if (successCount > 0) {
        const uploadMsg = successCount === 1
          ? t("imagingUpload.uploadSuccess").replace("{count}", String(successCount))
          : t("imagingUpload.uploadSuccessPlural").replace("{count}", String(successCount));
        toast.success(uploadMsg);
      } else {
        toast.info(t("imagingUpload.uploadCancelled"));
      }
    } else if (successCount > 0) {
      let message = successCount === 1
        ? t("imagingUpload.uploadSuccess").replace("{count}", String(successCount))
        : t("imagingUpload.uploadSuccessPlural").replace("{count}", String(successCount));
      if (replacedCount > 0) {
        message += ` (${replacedCount} ${t("imagingUpload.replaced")})`;
      }
      if (skippedCount > 0) {
        message += `, ${skippedCount} ${skippedCount > 1 ? t("imagingUpload.skippedPlural") : t("imagingUpload.skipped")}`;
      }
      toast.success(message);
    } else if (skippedCount > 0) {
      toast.info(
        skippedCount === 1
          ? t("imagingUpload.allSkipped").replace("{count}", String(skippedCount))
          : t("imagingUpload.allSkippedPlural").replace("{count}", String(skippedCount))
      );
    } else {
      toast.error(t("imagingUpload.uploadFailed"));
    }

    // Refresh the page and close dialog
    router.refresh();
    onOpenChange(false);
  };

  const handleCancelUpload = () => {
    if (step === "uploading") {
      setShowCancelConfirm(true);
    } else {
      onOpenChange(false);
    }
  };

  const confirmCancelUpload = () => {
    abortRef.current = true;
    setIsAborting(true);
    setShowCancelConfirm(false);
  };

  const handleClose = () => {
    if (step === "uploading") {
      setShowCancelConfirm(true);
    } else {
      onOpenChange(false);
    }
  };

  const getScanModalities = (dicomStudy: DicomStudyGroup): string[] => {
    const modalities = new Set<string>();
    dicomStudy.series.forEach(s => {
      if (s.modality) modalities.add(s.modality);
    });
    if (dicomStudy.modality) modalities.add(dicomStudy.modality);
    return Array.from(modalities);
  };

  const overallProgress = uploadProgress
    ? Math.round((uploadProgress.uploadedFiles / uploadProgress.totalFiles) * 100)
    : 0;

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
              {step === "uploading" && t("imagingUpload.uploading")}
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
              </div>
            )}

            {/* Step 3: Scan Selection (when multiple scans found) */}
            {step === "studies" && (
              <div className="flex flex-col h-full space-y-2">
                {editableScans.map((scanInfo, index) => {
                  const modalities = getScanModalities(scanInfo.dicomStudy);
                  return (
                    <div
                      key={scanInfo.dicomStudy.studyInstanceUid}
                      className={cn(
                        "flex items-start gap-3 p-3 rounded-lg border transition-colors",
                        scanInfo.isDuplicate && "border-amber-500/50 bg-amber-500/5",
                        !scanInfo.isDuplicate && scanInfo.selected && "border-primary/50 bg-primary/5",
                        !scanInfo.isDuplicate && !scanInfo.selected && "border-border hover:border-primary/30"
                      )}
                    >
                      <Checkbox
                        id={`scan-${index}`}
                        checked={scanInfo.selected}
                        onCheckedChange={() => toggleScanSelection(index)}
                        className="mt-1"
                      />
                      <label htmlFor={`scan-${index}`} className="flex-1 cursor-pointer">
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
                          <div className="mt-2 p-2 rounded bg-muted/50 text-xs">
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
                      </label>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Step 4: Review (edit details before upload) */}
            {step === "review" && selectedScans.length > 0 && (
              <div className="flex flex-col h-full">
                {parsedScans.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setStep("studies")}
                    className="mb-2 self-start"
                  >
                    <IconChevronLeft className="h-4 w-4 me-1 rtl:rotate-180" />
                    {t("imagingUpload.backToScanList")}
                  </Button>
                )}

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

            {/* Step 5: Uploading */}
            {step === "uploading" && uploadProgress && (
              <div className="py-8 space-y-6">
                <div className="flex items-center justify-center">
                  {isAborting ? (
                    <IconX className="h-10 w-10 text-muted-foreground" />
                  ) : (
                    <IconLoader2 className="h-10 w-10 text-primary animate-spin" />
                  )}
                </div>
                <div className="text-center">
                  <p className="font-medium">
                    {isAborting
                      ? t("imagingUpload.cancellingUpload")
                      : t("imagingUpload.uploadingScan").replace("{current}", String(uploadProgress.currentScan)).replace("{total}", String(uploadProgress.totalScans))}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {uploadProgress.currentScanTitle}
                  </p>
                </div>
                <div className="space-y-2">
                  <Progress value={overallProgress} className="h-2" />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{uploadProgress.uploadedFiles} / {uploadProgress.totalFiles} {t("imagingUpload.images")}</span>
                    <span>{overallProgress}%</span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground text-center">
                  {t("imagingUpload.dontCloseDialog")}
                </p>
              </div>
            )}
          </div>

          {/* Footer */}
          {(step === "select" || step === "studies" || step === "review" || step === "uploading") && (
            <SheetFooter className="px-6 py-4 border-t bg-muted/30 flex-shrink-0">
              <div className="flex gap-3 w-full items-center justify-between">
                {step === "studies" && (
                  <span className="text-sm text-muted-foreground">
                    {selectedScans.length} {t("imagingUpload.of")} {editableScans.length} {t("imagingUpload.selected")}
                  </span>
                )}
                <div className="flex gap-3 ms-auto">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCancelUpload}
                    disabled={isAborting}
                  >
                    {t("imagingUpload.cancel")}
                  </Button>
                  {step === "studies" && (
                    <Button
                      onClick={handleProceedToUpload}
                      disabled={selectedScans.length === 0}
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

      {/* Cancel confirmation dialog */}
      <AlertDialog open={showCancelConfirm} onOpenChange={setShowCancelConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("imagingUpload.cancelUploadTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("imagingUpload.cancelUploadDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("imagingUpload.continueUpload")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmCancelUpload} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {t("imagingUpload.cancelUpload")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
