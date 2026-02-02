"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { IconPlus, IconUpload } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { ImagingFilters } from "@/components/imaging/imaging-filters";
import { ImagingList } from "@/components/imaging/imaging-list";
import { ImagingUploadDialog } from "@/components/imaging/imaging-upload-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { deleteImagingStudy } from "@/lib/actions/imaging";
import type { ImagingStudy } from "@/lib/queries/imaging";
import { IMAGING_MAX_SIZE_BYTES } from "@/lib/storage/constraints";
import { getHumanReadableLimit, STORAGE_BUCKETS } from "@workspace/supabase/storage";
import { IMAGING_FILE_EXTENSIONS } from "@/lib/constants/imaging";

const ACCEPTED_EXTENSIONS = IMAGING_FILE_EXTENSIONS;
const MAX_SIZE = IMAGING_MAX_SIZE_BYTES;

interface ImagingPageClientProps {
  studies: ImagingStudy[];
  profileId: string;
  authUserId: string;
}

export function ImagingPageClient({
  studies,
  profileId,
  authUserId,
}: ImagingPageClientProps) {
  const router = useRouter();
  const [showUploadDialog, setShowUploadDialog] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [droppedFiles, setDroppedFiles] = React.useState<File[] | null>(null);
  const dragCounterRef = React.useRef(0);

  // Delete confirmation state
  const [deleteConfirm, setDeleteConfirm] = React.useState<{
    open: boolean;
    ids: string[];
    isBulk: boolean;
  }>({ open: false, ids: [], isBulk: false });
  const [isDeleting, setIsDeleting] = React.useState(false);

  // Validate DICOM file
  const validateDicomFile = (file: File): boolean => {
    const hasValidExtension = ACCEPTED_EXTENSIONS.some((ext) =>
      file.name.toLowerCase().endsWith(ext.toLowerCase())
    );
    // Accept files without extension (common for DICOM) or with valid extension
    if (!hasValidExtension && file.name.includes(".")) {
      return false;
    }
    if (file.size > MAX_SIZE) {
      return false;
    }
    return true;
  };

  // Handle drag events
  const handleDragEnter = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.types.includes("Files")) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    // Validate files
    const validFiles: File[] = [];
    for (const file of files) {
      if (validateDicomFile(file)) {
        validFiles.push(file);
      } else {
        toast.error(
          `${file.name}: Invalid DICOM file or exceeds ${getHumanReadableLimit(STORAGE_BUCKETS.IMAGING)}`
        );
      }
    }

    if (validFiles.length > 0) {
      setDroppedFiles(validFiles);
      setShowUploadDialog(true);
    }
  }, []);

  // Reset dropped files when dialog closes
  React.useEffect(() => {
    if (!showUploadDialog) {
      setDroppedFiles(null);
    }
  }, [showUploadDialog]);

  const handleDelete = (id: string) => {
    setDeleteConfirm({ open: true, ids: [id], isBulk: false });
  };

  const handleBulkDelete = (ids: string[]) => {
    if (ids.length === 0) return;
    setDeleteConfirm({ open: true, ids, isBulk: true });
  };

  const performDelete = async () => {
    setIsDeleting(true);
    try {
      let successCount = 0;
      let failCount = 0;

      for (const id of deleteConfirm.ids) {
        const result = await deleteImagingStudy(id);
        if (result.success) {
          successCount++;
        } else {
          failCount++;
        }
      }

      if (successCount > 0) {
        toast.success(
          deleteConfirm.isBulk
            ? `Deleted ${successCount} imaging ${successCount === 1 ? "record" : "records"}`
            : "Imaging record deleted successfully"
        );
        router.refresh();
      }
      if (failCount > 0) {
        toast.error(`Failed to delete ${failCount} ${failCount === 1 ? "record" : "records"}`);
      }
    } catch {
      toast.error("An error occurred while deleting");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="relative flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
        {/* Drag overlay */}
        {isDragging && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm border-2 border-dashed border-primary rounded-lg m-2">
            <div className="flex flex-col items-center gap-2 text-primary">
              <IconUpload className="h-12 w-12" />
              <p className="text-lg font-medium">Drop DICOM files to upload</p>
              <p className="text-sm text-muted-foreground">
                .dcm files up to {getHumanReadableLimit(STORAGE_BUCKETS.IMAGING)} each
              </p>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Medical Imaging</h1>
            <p className="text-muted-foreground">
              Upload and view your medical imaging studies.
            </p>
          </div>
          <Button onClick={() => setShowUploadDialog(true)} className="gap-2">
            <IconPlus className="h-4 w-4" />
            Upload Imaging
          </Button>
        </div>

        {/* Filters */}
        <ImagingFilters />

        {/* Imaging List */}
        <ImagingList
          studies={studies}
          onDelete={handleDelete}
          onBulkDelete={handleBulkDelete}
          onUpload={() => setShowUploadDialog(true)}
        />

        {/* Upload Dialog */}
        <ImagingUploadDialog
          open={showUploadDialog}
          onOpenChange={setShowUploadDialog}
          profileId={profileId}
          authUserId={authUserId}
          initialFiles={droppedFiles}
        />

        {/* Delete Confirmation Dialog */}
        <ConfirmDialog
          open={deleteConfirm.open}
          onOpenChange={(open) => setDeleteConfirm((prev) => ({ ...prev, open }))}
          title={deleteConfirm.isBulk ? "Delete imaging records?" : "Delete imaging record?"}
          description={
            deleteConfirm.isBulk
              ? `Are you sure you want to delete ${deleteConfirm.ids.length} imaging ${deleteConfirm.ids.length === 1 ? "record" : "records"}? This action cannot be undone.`
              : "Are you sure you want to delete this imaging record? This action cannot be undone."
          }
          confirmLabel="Delete"
          variant="destructive"
          onConfirm={performDelete}
          isLoading={isDeleting}
        />
      </div>
  );
}
