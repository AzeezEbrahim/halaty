"use client";

import * as React from "react";
import {
  IconAlertCircle,
  IconCamera,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconFolder,
  IconLoader2,
  IconRotate,
  IconSparkles,
  IconUpload,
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
import { Textarea } from "@workspace/ui/components/textarea";
import { DatePicker } from "@workspace/ui/components/date-picker";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  uploadFile,
  validateFile,
  generateFilePath,
} from "@/lib/utils/file-upload";
import {
  createDocuments,
  checkDuplicateDocuments,
  deleteDocument,
  type DuplicateDocumentInfo,
} from "@/lib/actions/documents";
import { checkUploadLimits } from "@/lib/actions/check-limits";
import { useLocale } from "@/components/providers/locale-provider";
import {
  DEFAULT_DOCUMENT_TAGS,
  DOCUMENT_TAG_KEYS,
  type DefaultDocumentTag,
} from "@/lib/constants/tags";
import {
  DOCUMENT_ALLOWED_MIME_TYPES,
  DOCUMENT_MAX_SIZE_BYTES,
} from "@/lib/storage/constraints";
import { DOCUMENT_ACCEPT_ATTRIBUTE } from "@/lib/constants/documents";
import {
  getHumanReadableLimit,
  STORAGE_BUCKETS,
} from "@workspace/supabase/storage";
import { cn } from "@workspace/ui/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";

const MAX_FILES = 50;

interface DocumentUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: string;
  authUserId: string;
  initialFiles?: File[] | null;
}

const ACCEPTED_TYPES = DOCUMENT_ALLOWED_MIME_TYPES;
const MAX_SIZE = DOCUMENT_MAX_SIZE_BYTES;

type FileUploadStatus = "pending_check" | "uploading" | "success" | "error";
type PrefillStatus = "idle" | "loading" | "done" | "error";

interface FileMetadata {
  documentDate: string;
  hospitalName: string;
  doctorName: string;
  tags: string;
  notes: string;
}

interface FileEntry {
  id: string;
  file: File;
  title: string;
  status: FileUploadStatus;
  progress: number;
  error: string | null;
  uploadedPath: string | null;
  isDuplicate: boolean;
  existingDocument: DuplicateDocumentInfo | null;
  replaceExisting: boolean;
  metadata: FileMetadata;
  prefillStatus: PrefillStatus;
}

const EMPTY_METADATA: FileMetadata = {
  documentDate: "",
  hospitalName: "",
  doctorName: "",
  tags: "",
  notes: "",
};

function getFileFormat(file: File): string {
  const typeMap: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
    "image/heif": "heif",
    "image/tiff": "tiff",
    "image/gif": "gif",
    "image/bmp": "bmp",
  };

  const mimeFormat = typeMap[file.type];
  if (mimeFormat) return mimeFormat;

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const extMap: Record<string, string> = {
    pdf: "pdf",
    jpg: "jpg",
    jpeg: "jpg",
    png: "png",
    webp: "webp",
    heic: "heic",
    heif: "heif",
    tiff: "tiff",
    tif: "tiff",
    gif: "gif",
    bmp: "bmp",
  };
  return extMap[ext] ?? "jpg";
}

export function DocumentUploadDialog({
  open,
  onOpenChange,
  profileId,
  authUserId,
  initialFiles,
}: DocumentUploadDialogProps) {
  const { t } = useLocale();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const cameraInputRef = React.useRef<HTMLInputElement>(null);
  const uploadingIdsRef = React.useRef(new Set<string>());
  const duplicateCheckedRef = React.useRef(new Set<string>());
  const prefillStartedRef = React.useRef(new Set<string>());
  // Stable group id for this dialog session — every file uploaded while this
  // dialog is open shares the same id, so the global UploadToast renders
  // them as ONE row ("Documents · 3 / 5 · 60%") instead of 5 separate rows.
  // Reset on dialog clear (resetAll) and never within a session.
  const dialogGroupIdRef = React.useRef<string | null>(null);
  // Latest "expected" totals for the whole dialog session — kept up to date
  // as the user adds more files. New uploadFile() enqueues capture this; old
  // jobs in the queue keep their original (smaller) value, but the toast
  // takes Math.max across the group so the denominator always reflects the
  // current largest known plan.
  const expectedTotalsRef = React.useRef<{ files: number; bytes: number }>({ files: 0, bytes: 0 });
  const [files, setFiles] = React.useState<FileEntry[]>([]);
  const [isSaving, setIsSaving] = React.useState(false);
  const [expandedFileId, setExpandedFileId] = React.useState<string | null>(
    null,
  );
  const isMobile = useIsMobile();

  // Persist files across Sheet unmount/remount (Sheet unmounts children when closed)
  const cachedFilesRef = React.useRef<FileEntry[]>([]);
  const cachedExpandedRef = React.useRef<string | null>(null);

  // Save to cache whenever files change
  React.useEffect(() => {
    cachedFilesRef.current = files;
    cachedExpandedRef.current = expandedFileId;
  }, [files, expandedFileId]);

  // Restore from cache when dialog reopens with cached files
  React.useEffect(() => {
    if (open && files.length === 0 && cachedFilesRef.current.length > 0) {
      const cached = cachedFilesRef.current;
      // Re-populate refs so effects don't re-trigger uploads/prefills
      for (const f of cached) {
        if (f.status === "success") duplicateCheckedRef.current.add(f.id);
        if (f.prefillStatus !== "idle") prefillStartedRef.current.add(f.id);
      }
      setFiles(cached);
      setExpandedFileId(cachedExpandedRef.current);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const addFiles = React.useCallback(
    async (newFiles: File[]) => {
      const currentCount = files.length;
      const remaining = MAX_FILES - currentCount;
      if (remaining <= 0) {
        toast.error(
          t("documentUpload.maxFilesReached").replace(
            "{max}",
            String(MAX_FILES),
          ),
        );
        return;
      }

      const toAdd = newFiles.slice(0, remaining);
      if (newFiles.length > remaining) {
        toast.warning(
          t("documentUpload.filesLimited")
            .replace("{selected}", String(newFiles.length))
            .replace("{max}", String(MAX_FILES)),
        );
      }

      const validated: FileEntry[] = [];
      for (const file of toAdd) {
        const validation = validateFile(file, {
          allowedTypes: ACCEPTED_TYPES as unknown as string[],
          maxSize: MAX_SIZE,
        });
        if (!validation.valid) {
          toast.error(
            `${file.name}: ${validation.error ?? t("documentUpload.invalidFile")}`,
          );
          continue;
        }
        validated.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          title: file.name.replace(/\.[^/.]+$/, ""),
          status: "pending_check",
          progress: 0,
          error: null,
          uploadedPath: null,
          isDuplicate: false,
          existingDocument: null,
          replaceExisting: false,
          metadata: { ...EMPTY_METADATA },
          prefillStatus: "idle",
        });
      }

      if (validated.length === 0) return;

      // Pre-flight limit check before uploading
      const totalBytes = validated.reduce((sum, f) => sum + f.file.size, 0);
      const limitCheck = await checkUploadLimits({
        fileSizeBytes: totalBytes,
        recordCount: validated.length,
      });

      if (!limitCheck.canUpload) {
        toast.error(limitCheck.reason ?? t("documentUpload.uploadFailed"));
        return;
      }

      // Initialize the dialog session group on first add, and update the
      // expected totals so the toast denominator stays accurate even as the
      // user keeps dropping more files.
      if (!dialogGroupIdRef.current) {
        dialogGroupIdRef.current = `docs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      }
      const newTotalFiles = files.length + validated.length;
      const newTotalBytes =
        files.reduce((sum, f) => sum + f.file.size, 0) +
        validated.reduce((sum, f) => sum + f.file.size, 0);
      expectedTotalsRef.current = { files: newTotalFiles, bytes: newTotalBytes };

      // Limits OK - set status to uploading so the useEffect picks them up
      setFiles((prev) => [
        ...prev,
        ...validated.map((f) => ({ ...f, status: "uploading" as const })),
      ]);
    },
    [files.length, t],
  );

  // Upload each file as it enters the list (ref prevents duplicate uploads)
  React.useEffect(() => {
    for (const entry of files) {
      if (
        entry.status === "uploading" &&
        !uploadingIdsRef.current.has(entry.id)
      ) {
        uploadingIdsRef.current.add(entry.id);
        const filePath = generateFilePath(
          authUserId,
          profileId,
          entry.file.name,
        );

        uploadFile(
          entry.file,
          "documents",
          filePath,
          (p) => {
            // Only re-render when the integer percent actually changed.
            // tus-js-client fires onProgress dozens of times per second
            // and the prior version called setFiles every time, which
            // re-rendered the entire upload sheet for every byte.
            setFiles((prev) =>
              prev.map((f) => {
                if (f.id !== entry.id) return f;
                if (f.progress === p.percent) return f;
                return { ...f, progress: p.percent };
              }),
            );
          },
          undefined,
          {
            groupId: dialogGroupIdRef.current ?? undefined,
            // Single file: show its name. Multiple: show generic "Documents".
            // Uses the existing nav.documents key (populated in both en & ar).
            groupLabel:
              expectedTotalsRef.current.files === 1
                ? entry.file.name
                : t("nav.documents"),
            groupExpectedFiles: expectedTotalsRef.current.files,
            groupExpectedBytes: expectedTotalsRef.current.bytes,
          },
        ).then((result) => {
          uploadingIdsRef.current.delete(entry.id);
          setFiles((prev) =>
            prev.map((f) =>
              f.id === entry.id
                ? result.success
                  ? {
                      ...f,
                      status: "success" as const,
                      uploadedPath: result.path ?? null,
                      progress: 100,
                    }
                  : {
                      ...f,
                      status: "error" as const,
                      error: result.error ?? t("documentUpload.uploadFailed"),
                    }
                : f,
            ),
          );
        });
      }
    }
  }, [files, authUserId, profileId, t]);

  // AI Prefill: run concurrently per-file once each is uploaded
  React.useEffect(() => {
    for (const entry of files) {
      if (
        entry.status === "success" &&
        entry.uploadedPath &&
        entry.prefillStatus === "idle" &&
        !prefillStartedRef.current.has(entry.id)
      ) {
        prefillStartedRef.current.add(entry.id);

        // Mark as loading
        setFiles((prev) =>
          prev.map((f) =>
            f.id === entry.id ? { ...f, prefillStatus: "loading" as const } : f,
          ),
        );

        fetch("/api/documents/prefill", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storagePath: entry.uploadedPath,
            fileFormat: getFileFormat(entry.file),
          }),
          signal: AbortSignal.timeout(30_000),
        })
          .then(async (res) => {
            if (!res.ok) {
              const body = await res.text().catch(() => "");
              throw new Error(`Prefill HTTP ${res.status}: ${body.slice(0, 200)}`);
            }
            return res.json();
          })
          .then((suggestions) => {
            setFiles((prev) =>
              prev.map((f) => {
                if (f.id !== entry.id) return f;
                // null = AI service intentionally returned no suggestions
                if (!suggestions || (suggestions as { error?: string }).error)
                  return { ...f, prefillStatus: "done" as const };
                // Only override the title if the user hasn't typed over the
                // filename-derived default. Compare to the same default we
                // seed in `validated.push` so a user-edited title is sticky.
                const filenameDefault = f.file.name.replace(/\.[^/.]+$/, "");
                const titleUntouched = f.title === filenameDefault;
                return {
                  ...f,
                  title:
                    titleUntouched && suggestions.title
                      ? suggestions.title
                      : f.title,
                  prefillStatus: "done" as const,
                  metadata: {
                    documentDate:
                      f.metadata.documentDate || suggestions.documentDate || "",
                    hospitalName:
                      f.metadata.hospitalName || suggestions.hospitalName || "",
                    doctorName:
                      f.metadata.doctorName || suggestions.doctorName || "",
                    tags:
                      f.metadata.tags ||
                      (suggestions.tags?.length > 0
                        ? suggestions.tags.join(", ")
                        : ""),
                    notes: f.metadata.notes || suggestions.notes || "",
                  },
                };
              }),
            );
          })
          .catch((err) => {
            console.warn("[Prefill] failed for", entry.id, err);
            setFiles((prev) =>
              prev.map((f) =>
                f.id === entry.id
                  ? { ...f, prefillStatus: "error" as const }
                  : f,
              ),
            );
          });
      }
    }
  }, [files]);

  // Check for duplicates once all files are uploaded
  React.useEffect(() => {
    const successFiles = files.filter((f) => f.status === "success");
    const unchecked = successFiles.filter(
      (f) => !duplicateCheckedRef.current.has(f.id),
    );
    if (unchecked.length === 0) return;

    // Mark as checked immediately to avoid re-runs
    for (const f of unchecked) {
      duplicateCheckedRef.current.add(f.id);
    }

    const fileNames = unchecked.map((f) => f.file.name);
    checkDuplicateDocuments(profileId, fileNames).then((duplicates) => {
      const duplicateCount = Object.keys(duplicates).length;
      if (duplicateCount === 0) return;

      toast.warning(
        t("documentUpload.duplicatesFound").replace(
          "{count}",
          String(duplicateCount),
        ),
      );

      setFiles((prev) =>
        prev.map((f) => {
          const existing = duplicates[f.file.name];
          if (existing) {
            return {
              ...f,
              isDuplicate: true,
              existingDocument: existing,
              replaceExisting: false,
            };
          }
          return f;
        }),
      );
    });
  }, [files, profileId, t]);

  // Auto-expand the only file, or the first file when all uploads complete
  React.useEffect(() => {
    const successFiles = files.filter((f) => f.status === "success");
    if (
      successFiles.length === 1 &&
      expandedFileId === null &&
      successFiles[0]
    ) {
      setExpandedFileId(successFiles[0].id);
    }
  }, [files, expandedFileId]);

  // When dialog opens fresh (no cached files), clear refs for a clean start
  React.useEffect(() => {
    if (open && files.length === 0 && cachedFilesRef.current.length === 0) {
      uploadingIdsRef.current.clear();
      duplicateCheckedRef.current.clear();
      prefillStartedRef.current.clear();
      setExpandedFileId(null);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Handle initial files from drag-and-drop (only when no cached session exists)
  React.useEffect(() => {
    if (
      initialFiles &&
      initialFiles.length > 0 &&
      open &&
      files.length === 0 &&
      cachedFilesRef.current.length === 0
    ) {
      addFiles(initialFiles);
    }
  }, [initialFiles, open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;
    addFiles(Array.from(selected));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCameraCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const captured = e.target.files;
    if (!captured || captured.length === 0) return;
    addFiles(Array.from(captured));
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const removeFile = (id: string) => {
    duplicateCheckedRef.current.delete(id);
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const retryFile = (id: string) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === id
          ? {
              ...f,
              status: "uploading" as const,
              progress: 0,
              error: null,
              uploadedPath: null,
            }
          : f,
      ),
    );
  };

  const updateFileTitle = (id: string, title: string) => {
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, title } : f)));
  };

  const updateFileMetadata = (
    id: string,
    field: keyof FileMetadata,
    value: string,
  ) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, metadata: { ...f.metadata, [field]: value } } : f,
      ),
    );
  };

  const toggleReplaceExisting = (id: string) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, replaceExisting: !f.replaceExisting } : f,
      ),
    );
  };

  const handleClose = () => {
    if (!isSaving) {
      onOpenChange(false);
    }
  };

  const resetAll = () => {
    setFiles([]);
    uploadingIdsRef.current.clear();
    duplicateCheckedRef.current.clear();
    prefillStartedRef.current.clear();
    setExpandedFileId(null);
    cachedFilesRef.current = [];
    cachedExpandedRef.current = null;
    dialogGroupIdRef.current = null;
    expectedTotalsRef.current = { files: 0, bytes: 0 };
  };

  const allUploaded =
    files.length > 0 && files.every((f) => f.status === "success");
  const someUploading = files.some((f) => f.status === "uploading");
  const anyPrefilling = files.some((f) => f.prefillStatus === "loading");
  const allTitlesValid = files.every((f) => f.title.trim().length > 0);
  // Files that will actually be created: non-duplicates + duplicates the user chose to replace
  const filesToSubmit = files.filter(
    (f) => !f.isDuplicate || f.replaceExisting,
  );
  const skippedCount = files.filter(
    (f) => f.isDuplicate && !f.replaceExisting,
  ).length;
  const canSubmit =
    allUploaded &&
    allTitlesValid &&
    !isSaving &&
    !anyPrefilling &&
    filesToSubmit.length > 0;

  const handleSubmit = async () => {
    if (!canSubmit) return;

    setIsSaving(true);
    try {
      // Delete existing documents that the user chose to replace
      const toReplace = filesToSubmit.filter(
        (f) => f.isDuplicate && f.replaceExisting && f.existingDocument,
      );
      for (const f of toReplace) {
        await deleteDocument(f.existingDocument!.id);
      }

      const result = await createDocuments({
        profileId,
        files: filesToSubmit.map((f) => ({
          title: f.title.trim(),
          filePath: f.uploadedPath!,
          fileName: f.file.name,
          fileSizeBytes: f.file.size,
          fileFormat: getFileFormat(f.file),
          documentDate: f.metadata.documentDate || null,
          hospitalName: f.metadata.hospitalName || null,
          doctorName: f.metadata.doctorName || null,
          notes: f.metadata.notes || "",
          tags: f.metadata.tags
            ? f.metadata.tags
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean)
            : [],
        })),
      });

      if (result.success) {
        const count = result.data?.documentIds.length ?? filesToSubmit.length;
        let msg =
          count === 1
            ? t("documentUpload.uploadSuccess")
            : t("documentUpload.uploadSuccessMultiple").replace(
                "{count}",
                String(count),
              );
        if (toReplace.length > 0) {
          msg += ` (${toReplace.length} ${t("documentUpload.replaced")})`;
        }
        if (skippedCount > 0) {
          msg += `, ${skippedCount} ${t("documentUpload.skipped")}`;
        }
        toast.success(msg);
        resetAll();
        onOpenChange(false);
      } else {
        toast.error(
          result.error?._form?.[0] ?? t("documentUpload.uploadFailed"),
        );
      }
    } catch {
      toast.error(t("documentUpload.uploadFailed"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={handleClose}>
      <SheetContent
        side="right"
        className="sm:max-w-lg w-full p-0 flex flex-col h-full overflow-hidden"
      >
        <SheetHeader className="px-6 pt-6 pb-4 border-b bg-muted/30 flex-shrink-0">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <div className="flex items-center justify-center h-9 w-9 rounded-full bg-primary/10">
              <IconFolder className="h-5 w-5 text-primary" />
            </div>
            {t("documentUpload.title")}
          </SheetTitle>
          <SheetDescription>
            {t("documentUpload.description").replace(
              "{limit}",
              getHumanReadableLimit(STORAGE_BUCKETS.DOCUMENTS),
            )}{" "}
            {t("documentUpload.maxFilesHint").replace(
              "{max}",
              String(MAX_FILES),
            )}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto">
          <div className="px-6 py-5 space-y-5">
            {/* File Upload Area */}
            {files.length < MAX_FILES && (
              <div
                className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={DOCUMENT_ACCEPT_ATTRIBUTE}
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleCameraCapture}
                  className="hidden"
                />
                <IconUpload className="h-10 w-10 mx-auto text-muted-foreground" />
                <p className="mt-2 text-sm font-medium">
                  {files.length === 0
                    ? t("documentUpload.dropToSelectMultiple")
                    : t("documentUpload.addMoreFiles")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("documentUpload.supportedFormats")}
                </p>
                <p className="mt-2 text-xs text-muted-foreground/70">
                  {t("documentUpload.separateDocsNote")}
                </p>
                {isMobile && (
                  <div className="mt-4 flex flex-col items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-w-40"
                      onClick={(event) => {
                        event.stopPropagation();
                        cameraInputRef.current?.click();
                      }}
                    >
                      <IconCamera className="h-4 w-4 me-2" />
                      {t("documentUpload.useCamera")}
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      {t("documentUpload.useCameraHint")}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* File List */}
            {files.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">
                    {t("documentUpload.filesLabel")} ({files.length}/{MAX_FILES}
                    )
                  </Label>
                  {files.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-xs h-7 text-muted-foreground"
                      onClick={() => resetAll()}
                    >
                      {t("documentUpload.clearAll")}
                    </Button>
                  )}
                </div>

                <div className="space-y-2">
                  {files.map((entry) => (
                    <div
                      key={entry.id}
                      className={cn(
                        "flex items-start gap-3 p-3 rounded-lg border transition-colors",
                        entry.isDuplicate &&
                          "border-amber-500/50 bg-amber-500/5",
                        !entry.isDuplicate &&
                          entry.status === "success" &&
                          "border-primary/50 bg-primary/5",
                        !entry.isDuplicate &&
                          entry.status === "error" &&
                          "border-destructive/50 bg-destructive/5",
                        !entry.isDuplicate &&
                          entry.status === "uploading" &&
                          "border-border",
                      )}
                    >
                      <div className="mt-0.5 flex-shrink-0">
                        {entry.status === "uploading" && (
                          <IconLoader2 className="h-4 w-4 animate-spin text-primary" />
                        )}
                        {entry.status === "success" && !entry.isDuplicate && (
                          <IconCheck className="h-4 w-4 text-primary" />
                        )}
                        {entry.status === "success" && entry.isDuplicate && (
                          <IconAlertCircle className="h-4 w-4 text-amber-500" />
                        )}
                        {entry.status === "error" && (
                          <IconAlertCircle className="h-4 w-4 text-destructive" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium truncate">
                            {entry.file.name}
                          </p>
                          {entry.isDuplicate && (
                            <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 flex-shrink-0">
                              {t("documentUpload.duplicate")}
                            </span>
                          )}
                        </div>

                        {entry.status === "uploading" && (
                          <>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {t("documentUpload.uploading").replace(
                                "{percent}",
                                String(entry.progress),
                              )}
                            </p>
                            <div className="mt-1.5 w-full bg-muted rounded-full h-1">
                              <div
                                className="bg-primary h-1 rounded-full transition-all"
                                style={{ width: `${entry.progress}%` }}
                              />
                            </div>
                          </>
                        )}
                        {entry.status === "error" && (
                          <p className="text-xs text-destructive mt-0.5">
                            {entry.error}
                          </p>
                        )}
                        {entry.status === "success" && !entry.isDuplicate && (
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {(entry.file.size / 1024).toFixed(1)} KB
                          </p>
                        )}

                        {/* Duplicate info block */}
                        {entry.isDuplicate && entry.existingDocument && (
                          <div className="mt-2 p-2 rounded bg-muted/50 text-xs">
                            <p className="text-muted-foreground">
                              {t("documentUpload.alreadyUploaded").replace(
                                "{title}",
                                entry.existingDocument.title,
                              )}
                            </p>
                            <div className="flex items-center gap-2 mt-1.5">
                              <Checkbox
                                id={`replace-${entry.id}`}
                                checked={entry.replaceExisting}
                                onCheckedChange={() =>
                                  toggleReplaceExisting(entry.id)
                                }
                                className="h-4 w-4"
                              />
                              <label
                                htmlFor={`replace-${entry.id}`}
                                className="text-xs cursor-pointer"
                              >
                                {t("documentUpload.replaceExisting")}
                              </label>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        {entry.status === "error" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => retryFile(entry.id)}
                          >
                            <IconLoader2 className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => removeFile(entry.id)}
                        >
                          <IconX className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Per-File Metadata Cards */}
            {files.filter((f) => f.status === "success").length > 0 && (
              <div className="space-y-3 pt-2 border-t">
                <p className="text-xs text-muted-foreground pt-2">
                  {t("documentUpload.titleLabel")}{" "}
                  <span className="text-destructive">*</span>
                </p>

                {files
                  .filter((f) => f.status === "success")
                  .map((entry) => {
                    const isExpanded = expandedFileId === entry.id;
                    return (
                      <div
                        key={entry.id}
                        className="border rounded-lg overflow-hidden"
                      >
                        {/* Card header: file name + prefill status + expand toggle */}
                        <div
                          className="flex items-center gap-2 px-3 py-2.5 cursor-pointer hover:bg-muted/30 transition-colors"
                          onClick={() =>
                            setExpandedFileId(isExpanded ? null : entry.id)
                          }
                        >
                          {isExpanded ? (
                            <IconChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                          ) : (
                            <IconChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                          )}
                          <span className="flex-1 text-sm truncate">
                            {entry.file.name}
                          </span>
                          {entry.prefillStatus === "loading" && (
                            <span className="inline-flex items-center gap-1 text-xs text-primary flex-shrink-0">
                              <IconLoader2 className="h-3 w-3 animate-spin" />
                              {t("documentUpload.prefilling")}
                            </span>
                          )}
                          {entry.prefillStatus === "done" && (
                            <IconSparkles className="h-3.5 w-3.5 text-primary/60 flex-shrink-0" />
                          )}
                          {entry.prefillStatus === "error" && (
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary flex-shrink-0 transition-colors"
                              onClick={(e) => {
                                e.stopPropagation();
                                prefillStartedRef.current.delete(entry.id);
                                setFiles((prev) =>
                                  prev.map((f) =>
                                    f.id === entry.id
                                      ? { ...f, prefillStatus: "idle" as const }
                                      : f,
                                  ),
                                );
                              }}
                            >
                              <IconRotate className="h-3 w-3" />
                              {t("documentUpload.prefillRetry")}
                            </button>
                          )}
                        </div>

                        {/* Always-visible title input */}
                        <div className="px-3 pb-2.5">
                          <Input
                            placeholder={t("documentUpload.titlePlaceholder")}
                            value={entry.title}
                            onChange={(e) =>
                              updateFileTitle(entry.id, e.target.value)
                            }
                            className="h-8 text-sm"
                          />
                        </div>

                        {/* Expandable metadata section */}
                        {isExpanded && (
                          <div className="px-3 pb-3 space-y-3 border-t pt-3">
                            <div className="grid gap-3 sm:grid-cols-2">
                              <div className="space-y-1.5">
                                <Label className="text-xs">
                                  {t("documentUpload.dateLabel")}
                                </Label>
                                <DatePicker
                                  id={`date-${entry.id}`}
                                  name={`date-${entry.id}`}
                                  value={entry.metadata.documentDate}
                                  onChange={(value) =>
                                    updateFileMetadata(
                                      entry.id,
                                      "documentDate",
                                      value,
                                    )
                                  }
                                  placeholder={t("documentUpload.selectDate")}
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label className="text-xs">
                                  {t("documentUpload.hospitalLabel")}
                                </Label>
                                <Input
                                  placeholder={t(
                                    "documentUpload.hospitalPlaceholder",
                                  )}
                                  value={entry.metadata.hospitalName}
                                  onChange={(e) =>
                                    updateFileMetadata(
                                      entry.id,
                                      "hospitalName",
                                      e.target.value,
                                    )
                                  }
                                  className="h-8 text-sm"
                                />
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs">
                                {t("documentUpload.doctorLabel")}
                              </Label>
                              <Input
                                placeholder={t(
                                  "documentUpload.doctorPlaceholder",
                                )}
                                value={entry.metadata.doctorName}
                                onChange={(e) =>
                                  updateFileMetadata(
                                    entry.id,
                                    "doctorName",
                                    e.target.value,
                                  )
                                }
                                className="h-8 text-sm"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs">
                                {t("documentUpload.tagsLabel")}
                              </Label>
                              <Input
                                placeholder={t(
                                  "documentUpload.tagsPlaceholder",
                                )}
                                value={entry.metadata.tags}
                                onChange={(e) =>
                                  updateFileMetadata(
                                    entry.id,
                                    "tags",
                                    e.target.value,
                                  )
                                }
                                className="h-8 text-sm"
                              />
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {DEFAULT_DOCUMENT_TAGS.map((tag) => {
                                  const currentTags = entry.metadata.tags
                                    .split(",")
                                    .map((t) => t.trim().toLowerCase())
                                    .filter(Boolean);
                                  const isSelected = currentTags.includes(
                                    tag.toLowerCase(),
                                  );
                                  const translationKey =
                                    DOCUMENT_TAG_KEYS[
                                      tag as DefaultDocumentTag
                                    ];
                                  const tagLabel = translationKey
                                    ? t(translationKey)
                                    : tag;
                                  return (
                                    <button
                                      key={tag}
                                      type="button"
                                      onClick={() => {
                                        if (isSelected) {
                                          const newTags = currentTags
                                            .filter(
                                              (t) => t !== tag.toLowerCase(),
                                            )
                                            .join(", ");
                                          updateFileMetadata(
                                            entry.id,
                                            "tags",
                                            newTags,
                                          );
                                        } else {
                                          const newTags = entry.metadata.tags
                                            ? `${entry.metadata.tags}, ${tag}`
                                            : tag;
                                          updateFileMetadata(
                                            entry.id,
                                            "tags",
                                            newTags,
                                          );
                                        }
                                      }}
                                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium transition-colors ${
                                        isSelected
                                          ? "bg-primary text-primary-foreground"
                                          : "bg-muted text-muted-foreground hover:bg-muted/80"
                                      }`}
                                    >
                                      {tagLabel}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <Label className="text-xs">
                                {t("documentUpload.notesLabel")}
                              </Label>
                              <Textarea
                                placeholder={t(
                                  "documentUpload.notesPlaceholder",
                                )}
                                rows={2}
                                value={entry.metadata.notes}
                                onChange={(e) =>
                                  updateFileMetadata(
                                    entry.id,
                                    "notes",
                                    e.target.value,
                                  )
                                }
                                className="text-sm"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            <div className="h-4" />
          </div>
        </div>

        <SheetFooter className="px-6 py-4 border-t bg-muted/30 flex-shrink-0">
          <div className="flex gap-3 w-full sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                resetAll();
                onOpenChange(false);
              }}
              className="flex-1 sm:flex-none"
              disabled={isSaving}
            >
              {t("documentUpload.cancel")}
            </Button>
            <Button
              type="button"
              disabled={!canSubmit}
              className="flex-1 sm:flex-none"
              onClick={handleSubmit}
            >
              {isSaving ? (
                <>
                  <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                  {t("documentUpload.saving")}
                </>
              ) : someUploading ? (
                <>
                  <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                  {t("documentUpload.uploadingBtn")}
                </>
              ) : filesToSubmit.length > 1 ? (
                t("documentUpload.saveDocuments").replace(
                  "{count}",
                  String(filesToSubmit.length),
                )
              ) : (
                t("documentUpload.saveDocument")
              )}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
