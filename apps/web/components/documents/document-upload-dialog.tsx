"use client";

import * as React from "react";
import { useActionState } from "react";
import { IconUpload, IconCheck, IconLoader2, IconFileText } from "@tabler/icons-react";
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
import { uploadFile, validateFile, generateFilePath } from "@/lib/utils/file-upload";
import { createDocument } from "@/lib/actions/documents";
import { useLocale } from "@/components/providers/locale-provider";
import { DEFAULT_DOCUMENT_TAGS } from "@/lib/constants/tags";
import {
  DOCUMENT_ALLOWED_MIME_TYPES,
  DOCUMENT_MAX_SIZE_BYTES,
} from "@/lib/storage/constraints";
import { DOCUMENT_ACCEPT_ATTRIBUTE } from "@/lib/constants/documents";
import { getHumanReadableLimit, STORAGE_BUCKETS } from "@workspace/supabase/storage";

interface DocumentUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: string;
  authUserId: string;
  initialFile?: File | null;
}

const ACCEPTED_TYPES = DOCUMENT_ALLOWED_MIME_TYPES;
const MAX_SIZE = DOCUMENT_MAX_SIZE_BYTES;

type UploadStatus = "idle" | "uploading" | "success" | "error";

export function DocumentUploadDialog({
  open,
  onOpenChange,
  profileId,
  authUserId,
  initialFile,
}: DocumentUploadDialogProps) {
  const { t } = useLocale();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const formRef = React.useRef<HTMLFormElement>(null);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const [uploadStatus, setUploadStatus] = React.useState<UploadStatus>("idle");
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [uploadedFilePath, setUploadedFilePath] = React.useState<string | null>(null);

  // Controlled form fields to preserve values on error
  const [formData, setFormData] = React.useState({
    title: "",
    documentDate: "",
    hospitalName: "",
    doctorName: "",
    tags: "",
    notes: "",
  });

  const [state, formAction, isPending] = useActionState(createDocument, null);

  // Auto-start upload when file is selected
  const startUpload = React.useCallback(async (file: File) => {
    const filePath = generateFilePath(authUserId, profileId, file.name);

    setUploadStatus("uploading");
    setUploadProgress(0);

    const result = await uploadFile(
      file,
      "documents",
      filePath,
      (progress) => setUploadProgress(progress.percent)
    );

    if (result.success) {
      setUploadStatus("success");
      setUploadedFilePath(result.path ?? null);
    } else {
      setUploadStatus("error");
      setUploadError(result.error ?? t("documentUpload.uploadFailed"));
      toast.error(result.error ?? t("documentUpload.uploadFailed"));
    }
  }, [authUserId, profileId, t]);

  // Handle initial file from drag-and-drop
  React.useEffect(() => {
    if (initialFile && open) {
      const validation = validateFile(initialFile, {
        allowedTypes: ACCEPTED_TYPES as unknown as string[],
        maxSize: MAX_SIZE,
      });
      if (validation.valid) {
        setSelectedFile(initialFile);
        setUploadStatus("idle");
        setUploadError(null);
        setUploadedFilePath(null);
        startUpload(initialFile);
      } else {
        toast.error(validation.error ?? t("documentUpload.invalidFile"));
      }
    }
  }, [initialFile, open, startUpload]);

  // Handle form submission result
  React.useEffect(() => {
    if (state?.success) {
      toast.success(t("documentUpload.uploadSuccess"));
      handleClose();
    } else if (state && !state.success && state.error?._form) {
      toast.error(state.error._form[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleClose is stable, only need to react to state changes
  }, [state, t]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file
    const validation = validateFile(file, {
      allowedTypes: ACCEPTED_TYPES as unknown as string[],
      maxSize: MAX_SIZE,
    });
    if (!validation.valid) {
      toast.error(validation.error ?? t("documentUpload.invalidFile"));
      return;
    }

    setSelectedFile(file);
    setUploadStatus("idle");
    setUploadError(null);
    setUploadedFilePath(null);

    // Auto-start upload
    startUpload(file);
  };

  const handleRetryUpload = () => {
    if (selectedFile) {
      setUploadError(null);
      startUpload(selectedFile);
    }
  };

  const handleCancelUpload = () => {
    setSelectedFile(null);
    setUploadStatus("idle");
    setUploadProgress(0);
    setUploadError(null);
    setUploadedFilePath(null);
    setFormData({
      title: "",
      documentDate: "",
      hospitalName: "",
      doctorName: "",
      tags: "",
      notes: "",
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = () => {
    handleCancelUpload();
    onOpenChange(false);
  };

  const getFileFormat = (file: File): string => {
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

    // Try MIME type first
    const mimeFormat = typeMap[file.type];
    if (mimeFormat) {
      return mimeFormat;
    }

    // Fallback to file extension
    const ext = file.name.split('.').pop()?.toLowerCase() ?? "";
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
  };

  // Can submit when upload is successful
  const canSubmit = uploadStatus === "success" && uploadedFilePath && !isPending;
  const isUploading = uploadStatus === "uploading";

  return (
    <Sheet open={open} onOpenChange={handleClose}>
      <SheetContent side="right" className="sm:max-w-lg w-full p-0 flex flex-col h-full overflow-hidden">
        <SheetHeader className="px-6 pt-6 pb-4 border-b bg-muted/30 flex-shrink-0">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <div className="flex items-center justify-center h-9 w-9 rounded-full bg-primary/10">
              <IconFileText className="h-5 w-5 text-primary" />
            </div>
            {t("documentUpload.title")}
          </SheetTitle>
          <SheetDescription>
            {t("documentUpload.description").replace("{limit}", getHumanReadableLimit(STORAGE_BUCKETS.DOCUMENTS))}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto">
          <form ref={formRef} action={formAction} className="px-6 py-5 space-y-5">
            {/* Hidden fields */}
            <input type="hidden" name="profileId" value={profileId} />
            {uploadedFilePath && (
              <>
                <input type="hidden" name="filePath" value={uploadedFilePath} />
                <input
                  type="hidden"
                  name="fileName"
                  value={selectedFile?.name ?? ""}
                />
                <input
                  type="hidden"
                  name="fileSizeBytes"
                  value={selectedFile?.size ?? 0}
                />
                <input
                  type="hidden"
                  name="fileFormat"
                  value={selectedFile ? getFileFormat(selectedFile) : ""}
                />
              </>
            )}

            {/* File Upload Area */}
            {!selectedFile ? (
              <div
                className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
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
                  {t("documentUpload.dropToSelect")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("documentUpload.supportedFormats")}
                </p>
              </div>
            ) : (
              <>
                {/* File Status Card */}
                <div className={`rounded-lg p-4 ${
                  uploadStatus === "success"
                    ? "bg-green-500/10 border border-green-500/20"
                    : uploadStatus === "error"
                    ? "bg-destructive/10 border border-destructive/20"
                    : "bg-muted"
                }`}>
                  <div className="flex items-center gap-3">
                    {uploadStatus === "uploading" && (
                      <IconLoader2 className="h-5 w-5 animate-spin text-primary" />
                    )}
                    {uploadStatus === "success" && (
                      <IconCheck className="h-5 w-5 text-green-500" />
                    )}
                    {uploadStatus === "error" && (
                      <div className="h-5 w-5 rounded-full bg-destructive flex items-center justify-center">
                        <span className="text-white text-xs">!</span>
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{selectedFile.name}</p>
                      {uploadStatus === "uploading" && (
                        <p className="text-xs text-muted-foreground">
                          {t("documentUpload.uploading").replace("{percent}", String(uploadProgress))}
                        </p>
                      )}
                      {uploadStatus === "success" && (
                        <p className="text-xs text-green-500">{t("documentUpload.uploadComplete")}</p>
                      )}
                      {uploadStatus === "error" && (
                        <p className="text-xs text-destructive">{uploadError}</p>
                      )}
                    </div>
                    {uploadStatus === "error" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleRetryUpload}
                      >
                        {t("documentUpload.retry")}
                      </Button>
                    )}
                  </div>
                  {uploadStatus === "uploading" && (
                    <div className="mt-2 w-full bg-muted rounded-full h-1.5">
                      <div
                        className="bg-primary h-1.5 rounded-full transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Metadata Form */}
                <div className="space-y-4 pt-2">
                  <div className="space-y-2">
                    <Label htmlFor="title">
                      {t("documentUpload.titleLabel")} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="title"
                      name="title"
                      placeholder={t("documentUpload.titlePlaceholder")}
                      value={formData.title || selectedFile.name.replace(/\.[^/.]+$/, "")}
                      onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                      required
                    />
                    {state && !state.success && state.error?.title && (
                      <p className="text-sm text-destructive">
                        {state.error.title[0]}
                      </p>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="documentDate">{t("documentUpload.dateLabel")}</Label>
                      <DatePicker
                        id="documentDate"
                        name="documentDate"
                        value={formData.documentDate}
                        onChange={(value) => setFormData(prev => ({ ...prev, documentDate: value }))}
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
                        onChange={(e) => setFormData(prev => ({ ...prev, hospitalName: e.target.value }))}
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
                      onChange={(e) => setFormData(prev => ({ ...prev, doctorName: e.target.value }))}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="tags">{t("documentUpload.tagsLabel")}</Label>
                    <Input
                      id="tags"
                      name="tags"
                      placeholder={t("documentUpload.tagsPlaceholder")}
                      value={formData.tags}
                      onChange={(e) => setFormData(prev => ({ ...prev, tags: e.target.value }))}
                    />
                    {/* Quick tag selection */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {DEFAULT_DOCUMENT_TAGS.slice(0, 10).map((tag) => {
                        const currentTags = formData.tags
                          .split(",")
                          .map((t) => t.trim().toLowerCase())
                          .filter(Boolean);
                        const isSelected = currentTags.includes(tag.toLowerCase());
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
                                const newTags = formData.tags
                                  ? `${formData.tags}, ${tag}`
                                  : tag;
                                setFormData((prev) => ({ ...prev, tags: newTags }));
                              }
                            }}
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium transition-colors ${
                              isSelected
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground hover:bg-muted/80"
                            }`}
                          >
                            {tag}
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
                      onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                    />
                  </div>
                </div>
              </>
            )}

            {/* Spacer for footer */}
            <div className="h-4" />
          </form>
        </div>

        <SheetFooter className="px-6 py-4 border-t bg-muted/30 flex-shrink-0">
          <div className="flex gap-3 w-full sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              className="flex-1 sm:flex-none"
            >
              {t("documentUpload.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              className="flex-1 sm:flex-none"
              onClick={() => formRef.current?.requestSubmit()}
            >
              {isPending ? (
                <>
                  <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                  {t("documentUpload.saving")}
                </>
              ) : isUploading ? (
                <>
                  <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                  {t("documentUpload.uploadingBtn")}
                </>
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
