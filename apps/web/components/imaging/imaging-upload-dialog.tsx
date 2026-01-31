"use client";

import * as React from "react";
import { useActionState } from "react";
import { IconUpload, IconX, IconFile } from "@tabler/icons-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Progress } from "@workspace/ui/components/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { uploadFile, validateFile, generateFilePath } from "@/lib/utils/file-upload";
import { createImagingStudy, uploadImagingInstance } from "@/lib/actions/imaging";

interface ImagingUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: string;
  authUserId: string;
}

const ACCEPTED_TYPES = [
  "application/dicom",
  "application/octet-stream", // DICOM files often come as this
];
const ACCEPTED_EXTENSIONS = [".dcm", ".dicom", ".DCM", ".DICOM"];
const MAX_SIZE = 100 * 1024 * 1024; // 100MB per file

const MODALITIES = [
  { value: "CT", label: "CT Scan" },
  { value: "MR", label: "MRI" },
  { value: "XR", label: "X-Ray" },
  { value: "US", label: "Ultrasound" },
  { value: "MG", label: "Mammography" },
  { value: "PT", label: "PET Scan" },
  { value: "NM", label: "Nuclear Medicine" },
  { value: "CR", label: "Computed Radiography" },
  { value: "DX", label: "Digital X-Ray" },
  { value: "OT", label: "Other" },
];

interface UploadingFile {
  file: File;
  progress: number;
  status: "pending" | "uploading" | "success" | "error";
  error?: string;
  filePath?: string;
}

export function ImagingUploadDialog({
  open,
  onOpenChange,
  profileId,
  authUserId,
}: ImagingUploadDialogProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = React.useState<UploadingFile[]>([]);
  const [isUploading, setIsUploading] = React.useState(false);
  const [allUploaded, setAllUploaded] = React.useState(false);
  const [modality, setModality] = React.useState<string>("CT");

  const [state, formAction, isPending] = useActionState(createImagingStudy, null);

  // Handle form submission result
  React.useEffect(() => {
    if (state?.success) {
      toast.success("Imaging study created successfully");
      handleClose();
    } else if (state && !state.success && state.error?._form) {
      toast.error(state.error._form[0]);
    }
  }, [state]);

  const validateDicomFile = (file: File): { valid: boolean; error?: string } => {
    // Check extension
    const hasValidExtension = ACCEPTED_EXTENSIONS.some((ext) =>
      file.name.toLowerCase().endsWith(ext.toLowerCase())
    );
    if (!hasValidExtension) {
      // Also accept files without extension (common for DICOM)
      if (file.name.includes(".")) {
        return { valid: false, error: "File must be a DICOM file (.dcm)" };
      }
    }

    // Check size
    if (file.size > MAX_SIZE) {
      return { valid: false, error: "File must be smaller than 100MB" };
    }

    return { valid: true };
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const validatedFiles: UploadingFile[] = [];

    for (const file of files) {
      const validation = validateDicomFile(file);
      if (validation.valid) {
        validatedFiles.push({
          file,
          progress: 0,
          status: "pending",
        });
      } else {
        toast.error(`${file.name}: ${validation.error}`);
      }
    }

    if (validatedFiles.length > 0) {
      setSelectedFiles((prev) => [...prev, ...validatedFiles]);
      setAllUploaded(false);
    }
  };

  const handleUploadAll = async () => {
    if (selectedFiles.length === 0) return;

    setIsUploading(true);
    // Create a study folder with timestamp
    const timestamp = Date.now();
    const basePath = `${authUserId}/${profileId}/imaging/${timestamp}`;
    let successCount = 0;

    for (let i = 0; i < selectedFiles.length; i++) {
      const item = selectedFiles[i];
      if (!item || item.status === "success") continue;

      // Update to uploading
      setSelectedFiles((prev) =>
        prev.map((f, idx) =>
          idx === i ? { ...f, status: "uploading" as const, progress: 0 } : f
        )
      );

      const sanitizedName = item.file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
      const filePath = `${basePath}/${sanitizedName}`;

      const result = await uploadFile(
        item.file,
        "imaging",
        filePath,
        (progress) => {
          setSelectedFiles((prev) =>
            prev.map((f, idx) =>
              idx === i ? { ...f, progress: progress.percent } : f
            )
          );
        }
      );

      if (result.success) {
        setSelectedFiles((prev) =>
          prev.map((f, idx) =>
            idx === i
              ? { ...f, status: "success" as const, filePath: result.path ?? undefined }
              : f
          )
        );
        successCount++;
      } else {
        setSelectedFiles((prev) =>
          prev.map((f, idx) =>
            idx === i
              ? { ...f, status: "error" as const, error: result.error ?? "Upload failed" }
              : f
          )
        );
      }
    }

    setIsUploading(false);
    if (successCount === selectedFiles.length) {
      setAllUploaded(true);
      toast.success(`${successCount} file(s) uploaded successfully`);
    } else if (successCount > 0) {
      toast.warning(`${successCount} of ${selectedFiles.length} files uploaded`);
    }
  };

  const handleRemoveFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleClose = () => {
    setSelectedFiles([]);
    setIsUploading(false);
    setAllUploaded(false);
    setModality("CT");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    onOpenChange(false);
  };

  const totalProgress =
    selectedFiles.length > 0
      ? selectedFiles.reduce((sum, f) => sum + f.progress, 0) / selectedFiles.length
      : 0;

  const canSubmit = allUploaded && selectedFiles.length > 0 && !isPending;

  // Get folder path for the form
  const folderPath = selectedFiles.length > 0 && selectedFiles[0]?.filePath
    ? selectedFiles[0].filePath.split("/").slice(0, -1).join("/")
    : "";

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Upload Medical Imaging</DialogTitle>
          <DialogDescription>
            Upload DICOM files (.dcm) for your medical imaging study.
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="space-y-4">
          {/* Hidden fields */}
          <input type="hidden" name="profileId" value={profileId} />
          <input type="hidden" name="modality" value={modality} />
          {folderPath && (
            <input type="hidden" name="folderPath" value={folderPath} />
          )}

          {/* File Upload Area */}
          {selectedFiles.length === 0 ? (
            <div
              className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".dcm,.dicom,application/dicom"
                multiple
                onChange={handleFileSelect}
                className="hidden"
              />
              <IconUpload className="h-10 w-10 mx-auto text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">
                Click to select DICOM files
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                .dcm files up to 100MB each. Multiple files supported.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* File list */}
              <div className="max-h-48 overflow-y-auto space-y-2">
                {selectedFiles.map((item, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-3 p-2 rounded-lg bg-muted/50"
                  >
                    <IconFile className="h-5 w-5 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {item.file.name}
                      </p>
                      {item.status === "uploading" && (
                        <Progress value={item.progress} className="h-1 mt-1" />
                      )}
                      {item.status === "error" && (
                        <p className="text-xs text-destructive">{item.error}</p>
                      )}
                      {item.status === "success" && (
                        <p className="text-xs text-green-600">Uploaded</p>
                      )}
                    </div>
                    {item.status !== "uploading" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 shrink-0"
                        onClick={() => handleRemoveFile(index)}
                      >
                        <IconX className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              {/* Add more files */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
              >
                <IconUpload className="mr-2 h-4 w-4" />
                Add More Files
              </Button>

              {/* Overall progress */}
              {isUploading && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Uploading...</span>
                    <span>{Math.round(totalProgress)}%</span>
                  </div>
                  <Progress value={totalProgress} />
                </div>
              )}

              {/* Upload button */}
              {!allUploaded && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleUploadAll}
                  disabled={isUploading}
                >
                  <IconUpload className="mr-2 h-4 w-4" />
                  {isUploading ? "Uploading..." : "Upload All Files"}
                </Button>
              )}
            </div>
          )}

          {/* Form Fields (shown after successful upload) */}
          {allUploaded && (
            <div className="space-y-4 pt-4 border-t">
              <div className="space-y-2">
                <Label htmlFor="title">
                  Study Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="title"
                  name="title"
                  placeholder="e.g., Chest CT Scan"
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
                  <Label htmlFor="modality">Modality</Label>
                  <Select value={modality} onValueChange={setModality}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select modality" />
                    </SelectTrigger>
                    <SelectContent>
                      {MODALITIES.map((m) => (
                        <SelectItem key={m.value} value={m.value}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="studyDate">Study Date</Label>
                  <Input id="studyDate" name="studyDate" type="date" />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="bodyPart">Body Part</Label>
                <Input
                  id="bodyPart"
                  name="bodyPart"
                  placeholder="e.g., Chest, Head, Spine"
                />
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {isPending ? "Saving..." : "Save Study"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
