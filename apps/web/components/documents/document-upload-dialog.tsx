"use client";

import * as React from "react";
import { IconUpload, IconCheck, IconLoader2, IconFolder, IconX, IconAlertCircle } from "@tabler/icons-react";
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
import { uploadFile, validateFile, generateFilePath } from "@/lib/utils/file-upload";
import { createDocuments, checkDuplicateDocuments, deleteDocument, type DuplicateDocumentInfo } from "@/lib/actions/documents";
import { getPrefillSuggestions } from "@/lib/actions/process-document";
import { checkUploadLimits } from "@/lib/actions/check-limits";
import { useLocale } from "@/components/providers/locale-provider";
import { DEFAULT_DOCUMENT_TAGS, DOCUMENT_TAG_KEYS, type DefaultDocumentTag } from "@/lib/constants/tags";
import {
  DOCUMENT_ALLOWED_MIME_TYPES,
  DOCUMENT_MAX_SIZE_BYTES,
} from "@/lib/storage/constraints";
import { DOCUMENT_ACCEPT_ATTRIBUTE } from "@/lib/constants/documents";
import { getHumanReadableLimit, STORAGE_BUCKETS } from "@workspace/supabase/storage";
import { cn } from "@workspace/ui/lib/utils";

const MAX_FILES = 1;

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
}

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
    pdf: "pdf", jpg: "jpg", jpeg: "jpg", png: "png", webp: "webp",
    heic: "heic", heif: "heif", tiff: "tiff", tif: "tiff", gif: "gif", bmp: "bmp",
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
  const uploadingIdsRef = React.useRef(new Set<string>());
  const duplicateCheckedRef = React.useRef(new Set<string>());
  const [files, setFiles] = React.useState<FileEntry[]>([]);
  const [isSaving, setIsSaving] = React.useState(false);
  const [isPrefilling, setIsPrefilling] = React.useState(false);
  const prefillDoneRef = React.useRef(false);

  // Shared metadata
  const [formData, setFormData] = React.useState({
    documentDate: "",
    hospitalName: "",
    doctorName: "",
    tags: "",
    notes: "",
  });

  const addFiles = React.useCallback(
    async (newFiles: File[]) => {
      const currentCount = files.length;
      const remaining = MAX_FILES - currentCount;
      if (remaining <= 0) {
        toast.error(t("documentUpload.maxFilesReached").replace("{max}", String(MAX_FILES)));
        return;
      }

      const toAdd = newFiles.slice(0, remaining);
      if (newFiles.length > remaining) {
        toast.warning(
          t("documentUpload.filesLimited")
            .replace("{selected}", String(newFiles.length))
            .replace("{max}", String(MAX_FILES))
        );
      }

      const validated: FileEntry[] = [];
      for (const file of toAdd) {
        const validation = validateFile(file, {
          allowedTypes: ACCEPTED_TYPES as unknown as string[],
          maxSize: MAX_SIZE,
        });
        if (!validation.valid) {
          toast.error(`${file.name}: ${validation.error ?? t("documentUpload.invalidFile")}`);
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

      // Limits OK - set status to uploading so the useEffect picks them up
      setFiles((prev) => [
        ...prev,
        ...validated.map((f) => ({ ...f, status: "uploading" as const })),
      ]);
    },
    [files.length, t]
  );

  // Upload each file as it enters the list (ref prevents duplicate uploads)
  React.useEffect(() => {
    for (const entry of files) {
      if (entry.status === "uploading" && !uploadingIdsRef.current.has(entry.id)) {
        uploadingIdsRef.current.add(entry.id);
        const filePath = generateFilePath(authUserId, profileId, entry.file.name);

        uploadFile(entry.file, "documents", filePath, (p) => {
          setFiles((prev) =>
            prev.map((f) =>
              f.id === entry.id ? { ...f, progress: p.percent } : f
            )
          );
        }).then((result) => {
          uploadingIdsRef.current.delete(entry.id);
          setFiles((prev) =>
            prev.map((f) =>
              f.id === entry.id
                ? result.success
                  ? { ...f, status: "success" as const, uploadedPath: result.path ?? null, progress: 100 }
                  : { ...f, status: "error" as const, error: result.error ?? t("documentUpload.uploadFailed") }
                : f
            )
          );
        });
      }
    }
  }, [files, authUserId, profileId, t]);

  // AI Prefill: once the first file is uploaded, get AI suggestions for form fields
  React.useEffect(() => {
    if (prefillDoneRef.current) return;
    const firstSuccess = files.find((f) => f.status === "success" && f.uploadedPath);
    if (!firstSuccess) return;

    prefillDoneRef.current = true;
    setIsPrefilling(true);

    getPrefillSuggestions(firstSuccess.uploadedPath!, getFileFormat(firstSuccess.file))
      .then((suggestions) => {
        if (!suggestions) return;
        setFormData((prev) => ({
          documentDate: prev.documentDate || suggestions.documentDate || "",
          hospitalName: prev.hospitalName || suggestions.hospitalName || "",
          doctorName: prev.doctorName || suggestions.doctorName || "",
          tags: prev.tags || (suggestions.tags.length > 0 ? suggestions.tags.join(", ") : ""),
          notes: prev.notes || suggestions.notes || "",
        }));
        // Update file titles if AI suggested one and the user hasn't changed it
        if (suggestions.title) {
          setFiles((prev) =>
            prev.map((f) => {
              if (f.id === firstSuccess.id && f.title === firstSuccess.file.name.replace(/\.[^/.]+$/, "")) {
                return { ...f, title: suggestions.title! };
              }
              return f;
            })
          );
        }
      })
      .catch(() => {/* prefill is best-effort */})
      .finally(() => setIsPrefilling(false));
  }, [files]);

  // Check for duplicates once all files are uploaded
  React.useEffect(() => {
    const successFiles = files.filter((f) => f.status === "success");
    const unchecked = successFiles.filter((f) => !duplicateCheckedRef.current.has(f.id));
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
        t("documentUpload.duplicatesFound").replace("{count}", String(duplicateCount))
      );

      setFiles((prev) =>
        prev.map((f) => {
          const existing = duplicates[f.file.name];
          if (existing) {
            return { ...f, isDuplicate: true, existingDocument: existing, replaceExisting: false };
          }
          return f;
        })
      );
    });
  }, [files, profileId, t]);

  // Reset all state when dialog opens fresh
  React.useEffect(() => {
    if (open) {
      setFiles([]);
      uploadingIdsRef.current.clear();
      duplicateCheckedRef.current.clear();
      prefillDoneRef.current = false;
      setIsPrefilling(false);
      setFormData({ documentDate: "", hospitalName: "", doctorName: "", tags: "", notes: "" });
    }
  }, [open]);

  // Handle initial files from drag-and-drop
  React.useEffect(() => {
    if (initialFiles && initialFiles.length > 0 && open && files.length === 0) {
      addFiles(initialFiles);
    }
  }, [initialFiles, open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files;
    if (!selected || selected.length === 0) return;
    addFiles(Array.from(selected));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeFile = (id: string) => {
    duplicateCheckedRef.current.delete(id);
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const retryFile = (id: string) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, status: "uploading" as const, progress: 0, error: null, uploadedPath: null } : f
      )
    );
  };

  const updateFileTitle = (id: string, title: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, title } : f))
    );
  };

  const toggleReplaceExisting = (id: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, replaceExisting: !f.replaceExisting } : f))
    );
  };

  const handleClose = () => {
    if (!isSaving) {
      setFiles([]);
      uploadingIdsRef.current.clear();
      duplicateCheckedRef.current.clear();
      prefillDoneRef.current = false;
      setFormData({ documentDate: "", hospitalName: "", doctorName: "", tags: "", notes: "" });
      onOpenChange(false);
    }
  };

  const allUploaded = files.length > 0 && files.every((f) => f.status === "success");
  const someUploading = files.some((f) => f.status === "uploading");
  const allTitlesValid = files.every((f) => f.title.trim().length > 0);
  // Files that will actually be created: non-duplicates + duplicates the user chose to replace
  const filesToSubmit = files.filter((f) => !f.isDuplicate || f.replaceExisting);
  const skippedCount = files.filter((f) => f.isDuplicate && !f.replaceExisting).length;
  const canSubmit = allUploaded && allTitlesValid && !isSaving && !isPrefilling && filesToSubmit.length > 0;

  const handleSubmit = async () => {
    if (!canSubmit) return;

    setIsSaving(true);
    try {
      // Delete existing documents that the user chose to replace
      const toReplace = filesToSubmit.filter((f) => f.isDuplicate && f.replaceExisting && f.existingDocument);
      for (const f of toReplace) {
        await deleteDocument(f.existingDocument!.id);
      }

      const tags = formData.tags
        ? formData.tags.split(",").map((t) => t.trim()).filter(Boolean)
        : [];

      const result = await createDocuments({
        profileId,
        files: filesToSubmit.map((f) => ({
          title: f.title.trim(),
          filePath: f.uploadedPath!,
          fileName: f.file.name,
          fileSizeBytes: f.file.size,
          fileFormat: getFileFormat(f.file),
        })),
        documentDate: formData.documentDate || null,
        hospitalName: formData.hospitalName || null,
        doctorName: formData.doctorName || null,
        notes: formData.notes,
        tags,
      });

      if (result.success) {
        const count = result.data?.documentIds.length ?? filesToSubmit.length;
        let msg = count === 1
          ? t("documentUpload.uploadSuccess")
          : t("documentUpload.uploadSuccessMultiple").replace("{count}", String(count));
        if (toReplace.length > 0) {
          msg += ` (${toReplace.length} ${t("documentUpload.replaced")})`;
        }
        if (skippedCount > 0) {
          msg += `, ${skippedCount} ${t("documentUpload.skipped")}`;
        }
        toast.success(msg);
        handleClose();
      } else {
        toast.error(result.error?._form?.[0] ?? t("documentUpload.uploadFailed"));
      }
    } catch {
      toast.error(t("documentUpload.uploadFailed"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={handleClose}>
      <SheetContent side="right" className="sm:max-w-lg w-full p-0 flex flex-col h-full overflow-hidden">
        <SheetHeader className="px-6 pt-6 pb-4 border-b bg-muted/30 flex-shrink-0">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <div className="flex items-center justify-center h-9 w-9 rounded-full bg-primary/10">
              <IconFolder className="h-5 w-5 text-primary" />
            </div>
            {t("documentUpload.title")}
          </SheetTitle>
          <SheetDescription>
            {t("documentUpload.description").replace("{limit}", getHumanReadableLimit(STORAGE_BUCKETS.DOCUMENTS))}
            {" "}
            {t("documentUpload.maxFilesHint").replace("{max}", String(MAX_FILES))}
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
                  accept={DOCUMENT_ACCEPT_ATTRIBUTE}
                  onChange={handleFileSelect}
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
              </div>
            )}

            {/* File List */}
            {files.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">
                    {t("documentUpload.filesLabel")} ({files.length}/{MAX_FILES})
                  </Label>
                  {files.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-xs h-7 text-muted-foreground"
                      onClick={() => {
                        setFiles([]);
                        duplicateCheckedRef.current.clear();
                      }}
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
                        entry.isDuplicate && "border-amber-500/50 bg-amber-500/5",
                        !entry.isDuplicate && entry.status === "success" && "border-primary/50 bg-primary/5",
                        !entry.isDuplicate && entry.status === "error" && "border-destructive/50 bg-destructive/5",
                        !entry.isDuplicate && entry.status === "uploading" && "border-border"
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
                          {entry.status === "success" ? (
                            <Input
                              value={entry.title}
                              onChange={(e) => updateFileTitle(entry.id, e.target.value)}
                              className="h-7 text-sm flex-1"
                              placeholder={t("documentUpload.titlePlaceholder")}
                            />
                          ) : (
                            <p className="text-sm font-medium truncate">{entry.file.name}</p>
                          )}
                          {entry.isDuplicate && (
                            <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 flex-shrink-0">
                              {t("documentUpload.duplicate")}
                            </span>
                          )}
                        </div>

                        {entry.status === "uploading" && (
                          <>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {t("documentUpload.uploading").replace("{percent}", String(entry.progress))}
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
                          <p className="text-xs text-destructive mt-0.5">{entry.error}</p>
                        )}
                        {entry.status === "success" && !entry.isDuplicate && (
                          <p className="text-xs text-muted-foreground mt-0.5">{entry.file.name}</p>
                        )}

                        {/* Duplicate info block */}
                        {entry.isDuplicate && entry.existingDocument && (
                          <div className="mt-2 p-2 rounded bg-muted/50 text-xs">
                            <p className="text-muted-foreground">
                              {t("documentUpload.alreadyUploaded").replace("{title}", entry.existingDocument.title)}
                            </p>
                            <div className="flex items-center gap-2 mt-1.5">
                              <Checkbox
                                id={`replace-${entry.id}`}
                                checked={entry.replaceExisting}
                                onCheckedChange={() => toggleReplaceExisting(entry.id)}
                                className="h-4 w-4"
                              />
                              <label htmlFor={`replace-${entry.id}`} className="text-xs cursor-pointer">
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

            {/* Shared Metadata Form */}
            {files.length > 0 && (
              <div className="space-y-4 pt-2 border-t">
                <div className="flex items-center gap-2 pt-2">
                  {files.length > 1 && (
                    <p className="text-xs text-muted-foreground">
                      {t("documentUpload.sharedMetadataHint")}
                    </p>
                  )}
                  {isPrefilling && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-primary">
                      <IconLoader2 className="h-3 w-3 animate-spin" />
                      AI suggesting...
                    </span>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="documentDate">{t("documentUpload.dateLabel")}</Label>
                    <DatePicker
                      id="documentDate"
                      name="documentDate"
                      value={formData.documentDate}
                      onChange={(value) => setFormData((prev) => ({ ...prev, documentDate: value }))}
                      placeholder={t("documentUpload.selectDate")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="hospitalName">{t("documentUpload.hospitalLabel")}</Label>
                    <Input
                      id="hospitalName"
                      name="hospitalName"
                      placeholder={t("documentUpload.hospitalPlaceholder")}
                      value={formData.hospitalName}
                      onChange={(e) => setFormData((prev) => ({ ...prev, hospitalName: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="doctorName">{t("documentUpload.doctorLabel")}</Label>
                  <Input
                    id="doctorName"
                    name="doctorName"
                    placeholder={t("documentUpload.doctorPlaceholder")}
                    value={formData.doctorName}
                    onChange={(e) => setFormData((prev) => ({ ...prev, doctorName: e.target.value }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="tags">{t("documentUpload.tagsLabel")}</Label>
                  <Input
                    id="tags"
                    name="tags"
                    placeholder={t("documentUpload.tagsPlaceholder")}
                    value={formData.tags}
                    onChange={(e) => setFormData((prev) => ({ ...prev, tags: e.target.value }))}
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {DEFAULT_DOCUMENT_TAGS.map((tag) => {
                      const currentTags = formData.tags
                        .split(",")
                        .map((t) => t.trim().toLowerCase())
                        .filter(Boolean);
                      const isSelected = currentTags.includes(tag.toLowerCase());
                      const translationKey = DOCUMENT_TAG_KEYS[tag as DefaultDocumentTag];
                      const label = translationKey ? t(translationKey) : tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              const newTags = currentTags
                                .filter((t) => t !== tag.toLowerCase())
                                .join(", ");
                              setFormData((prev) => ({ ...prev, tags: newTags }));
                            } else {
                              const newTags = formData.tags ? `${formData.tags}, ${tag}` : tag;
                              setFormData((prev) => ({ ...prev, tags: newTags }));
                            }
                          }}
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium transition-colors ${
                            isSelected
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground hover:bg-muted/80"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="notes">{t("documentUpload.notesLabel")}</Label>
                  <Textarea
                    id="notes"
                    name="notes"
                    placeholder={t("documentUpload.notesPlaceholder")}
                    rows={2}
                    value={formData.notes}
                    onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
                  />
                </div>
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
              onClick={handleClose}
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
                t("documentUpload.saveDocuments").replace("{count}", String(filesToSubmit.length))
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
