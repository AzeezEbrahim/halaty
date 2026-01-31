"use client";

import * as React from "react";
import { useActionState } from "react";
import { IconUpload, IconX } from "@tabler/icons-react";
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
import { Textarea } from "@workspace/ui/components/textarea";
import { FileUploadProgress, type UploadStatus } from "@/components/file-upload-progress";
import { uploadFile, validateFile, generateFilePath } from "@/lib/utils/file-upload";
import { createDocument } from "@/lib/actions/documents";

interface DocumentUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileId: string;
  authUserId: string;
}

const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_SIZE = 10 * 1024 * 1024; // 10MB

export function DocumentUploadDialog({
  open,
  onOpenChange,
  profileId,
  authUserId,
}: DocumentUploadDialogProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const [uploadStatus, setUploadStatus] = React.useState<UploadStatus | null>(null);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [uploadedFilePath, setUploadedFilePath] = React.useState<string | null>(null);

  const [state, formAction, isPending] = useActionState(createDocument, null);

  // Handle form submission result
  React.useEffect(() => {
    if (state?.success) {
      toast.success("Document uploaded successfully");
      handleClose();
    } else if (state && !state.success && state.error?._form) {
      toast.error(state.error._form[0]);
    }
  }, [state]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file
    const validation = validateFile(file, {
      allowedTypes: ACCEPTED_TYPES,
      maxSize: MAX_SIZE,
    });
    if (!validation.valid) {
      toast.error(validation.error ?? "Invalid file");
      return;
    }

    setSelectedFile(file);
    setUploadStatus(null);
    setUploadError(null);
    setUploadedFilePath(null);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    const filePath = generateFilePath(authUserId, profileId, selectedFile.name);

    setUploadStatus("uploading");
    setUploadProgress(0);

    const result = await uploadFile(
      selectedFile,
      "documents",
      filePath,
      (progress) => setUploadProgress(progress.percent)
    );

    if (result.success) {
      setUploadStatus("success");
      setUploadedFilePath(result.path ?? null);
    } else {
      setUploadStatus("error");
      setUploadError(result.error ?? "Upload failed");
    }
  };

  const handleCancelUpload = () => {
    setSelectedFile(null);
    setUploadStatus(null);
    setUploadProgress(0);
    setUploadError(null);
    setUploadedFilePath(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = () => {
    handleCancelUpload();
    onOpenChange(false);
  };

  const getFileFormat = (file: File): string => {
    if (file.type === "application/pdf") return "pdf";
    if (file.type === "image/jpeg") return "jpg";
    if (file.type === "image/png") return "png";
    return "unknown";
  };

  const canSubmit =
    uploadStatus === "success" && uploadedFilePath && !isPending;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Upload Document</DialogTitle>
          <DialogDescription>
            Upload a medical document (PDF, JPG, or PNG). Max size: 10MB.
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="space-y-4">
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
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={handleFileSelect}
                className="hidden"
              />
              <IconUpload className="h-10 w-10 mx-auto text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">
                Click to select a file
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                PDF, JPG, or PNG up to 10MB
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <FileUploadProgress
                fileName={selectedFile.name}
                progress={uploadProgress}
                status={uploadStatus ?? "uploading"}
                error={uploadError ?? undefined}
                onCancel={handleCancelUpload}
                onRetry={handleUpload}
              />

              {!uploadStatus && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleUpload}
                >
                  <IconUpload className="mr-2 h-4 w-4" />
                  Start Upload
                </Button>
              )}
            </div>
          )}

          {/* Form Fields (shown after successful upload) */}
          {uploadStatus === "success" && (
            <div className="space-y-4 pt-4 border-t">
              <div className="space-y-2">
                <Label htmlFor="title">
                  Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="title"
                  name="title"
                  placeholder="e.g., Blood Test Results"
                  defaultValue={selectedFile?.name.replace(/\.[^/.]+$/, "")}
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
                  <Label htmlFor="documentDate">Document Date</Label>
                  <Input
                    id="documentDate"
                    name="documentDate"
                    type="date"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="hospitalName">Hospital/Clinic</Label>
                  <Input
                    id="hospitalName"
                    name="hospitalName"
                    placeholder="e.g., City Hospital"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="doctorName">Doctor Name</Label>
                <Input
                  id="doctorName"
                  name="doctorName"
                  placeholder="e.g., Dr. Smith"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="tags">Tags</Label>
                <Input
                  id="tags"
                  name="tags"
                  placeholder="e.g., blood work, annual checkup"
                />
                <p className="text-xs text-muted-foreground">
                  Separate multiple tags with commas
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  name="notes"
                  placeholder="Any additional notes about this document..."
                  rows={3}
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
              {isPending ? "Saving..." : "Save Document"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
