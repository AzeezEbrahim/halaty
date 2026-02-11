"use client";

import * as React from "react";
import { toast } from "sonner";
import { IconCamera, IconUpload, IconX, IconPhoto } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { cn } from "@workspace/ui/lib/utils";
import { uploadMedicationPhoto } from "@/lib/actions/medications";
import { checkUploadLimits } from "@/lib/actions/check-limits";
import type { Medication } from "@/lib/queries/medications";
import {
  MEDICATION_ALLOWED_MIME_TYPES,
  MEDICATION_MAX_SIZE_BYTES,
} from "@/lib/storage/constraints";
import { getHumanReadableLimit, STORAGE_BUCKETS } from "@workspace/supabase/storage";

interface MedicationPhotoUploadProps {
  medication: Medication | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MedicationPhotoUpload({
  medication,
  open,
  onOpenChange,
}: MedicationPhotoUploadProps) {
  const acceptTypes = React.useMemo(
    () => MEDICATION_ALLOWED_MIME_TYPES.join(","),
    []
  );
  const [isDragging, setIsDragging] = React.useState(false);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [isUploading, setIsUploading] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Reset state when dialog closes
  React.useEffect(() => {
    if (!open) {
      setSelectedFile(null);
      setPreviewUrl(null);
      setIsDragging(false);
    }
  }, [open]);

  // Handle file selection
  const handleFileSelect = (file: File) => {
    // Validate file type
    if (!(MEDICATION_ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
      toast.error("Please select a supported image format");
      return;
    }

    // Validate file size
    if (file.size > MEDICATION_MAX_SIZE_BYTES) {
      toast.error(`File too large. Maximum size is ${getHumanReadableLimit(STORAGE_BUCKETS.MEDICATIONS)}`);
      return;
    }

    setSelectedFile(file);

    // Create preview
    const reader = new FileReader();
    reader.onload = (e) => {
      setPreviewUrl(e.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleUpload = async () => {
    if (!medication || !selectedFile) return;

    setIsUploading(true);
    try {
      // Pre-flight storage limit check
      const limitCheck = await checkUploadLimits({
        fileSizeBytes: selectedFile.size,
        recordCount: 0, // Photo upload doesn't create a new record
      });
      if (!limitCheck.canUpload) {
        toast.error(limitCheck.reason ?? "Upload limit reached");
        setIsUploading(false);
        return;
      }

      const formData = new FormData();
      formData.append("photo", selectedFile);

      const result = await uploadMedicationPhoto(medication.id, formData);
      if (result.success) {
        toast.success("Photo uploaded successfully");
        onOpenChange(false);
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to upload photo");
      }
    } catch {
      toast.error("An error occurred while uploading");
    } finally {
      setIsUploading(false);
    }
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  if (!medication) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {medication.photo_path ? "Update" : "Add"} Photo
          </DialogTitle>
          <DialogDescription>
            Upload a photo of {medication.name} to help with identification.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Drop Zone / Preview */}
          {previewUrl ? (
            <div className="relative">
              <img
                src={previewUrl}
                alt="Preview"
                className="w-full h-48 object-cover rounded-lg"
              />
              <Button
                type="button"
                variant="destructive"
                size="icon"
                className="absolute top-2 end-2 h-8 w-8"
                onClick={handleClearFile}
              >
                <IconX className="h-4 w-4" />
                <span className="sr-only">Remove photo</span>
              </Button>
            </div>
          ) : (
            <div
              className={cn(
                "flex flex-col items-center justify-center gap-4 p-8 border-2 border-dashed rounded-lg cursor-pointer transition-colors",
                isDragging
                  ? "border-primary bg-primary/5"
                  : "border-muted-foreground/25 hover:border-primary/50"
              )}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                <IconPhoto className="h-8 w-8 text-muted-foreground" />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium">
                  Drop an image here, or click to select
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Images up to {getHumanReadableLimit(STORAGE_BUCKETS.MEDICATIONS)}
                </p>
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept={acceptTypes}
            onChange={handleInputChange}
            className="hidden"
          />

          {/* Current photo info */}
          {medication.photo_path && !previewUrl && (
            <p className="text-sm text-muted-foreground text-center">
              This medication already has a photo. Uploading a new one will replace it.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleUpload}
            disabled={!selectedFile || isUploading}
          >
            {isUploading ? (
              <>
                <IconUpload className="me-2 h-4 w-4 animate-pulse" />
                Uploading...
              </>
            ) : (
              <>
                <IconCamera className="me-2 h-4 w-4" />
                Upload Photo
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
