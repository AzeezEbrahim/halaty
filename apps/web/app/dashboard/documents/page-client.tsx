"use client";

import * as React from "react";
import { IconPlus, IconUpload } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DocumentFilters } from "@/components/documents/document-filters";
import { DocumentsList } from "@/components/documents/documents-list";
import { DocumentUploadDialog } from "@/components/documents/document-upload-dialog";
import { deleteDocument, bulkDeleteDocuments } from "@/lib/actions/documents";
import type { Document } from "@/lib/queries/documents";
import {
  DOCUMENT_ALLOWED_MIME_TYPES,
  DOCUMENT_MAX_SIZE_BYTES,
} from "@/lib/storage/constraints";
import { getHumanReadableLimit, STORAGE_BUCKETS } from "@workspace/supabase/storage";

const ACCEPTED_TYPES = DOCUMENT_ALLOWED_MIME_TYPES;
const MAX_SIZE = DOCUMENT_MAX_SIZE_BYTES;

interface DocumentsPageClientProps {
  documents: Document[];
  profileId: string;
  authUserId: string;
}

export function DocumentsPageClient({
  documents,
  profileId,
  authUserId,
}: DocumentsPageClientProps) {
  const [showUploadDialog, setShowUploadDialog] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [droppedFile, setDroppedFile] = React.useState<File | null>(null);
  const dragCounterRef = React.useRef(0);

  // Delete confirmation dialogs
  const [deleteConfirmId, setDeleteConfirmId] = React.useState<string | null>(null);
  const [bulkDeleteConfirmIds, setBulkDeleteConfirmIds] = React.useState<string[] | null>(null);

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

    const file = files[0];
    if (!file) return;

    // Validate file type (also allow by extension for HEIC/HEIF which may have empty MIME)
    const isValidType = (ACCEPTED_TYPES as readonly string[]).includes(file.type) ||
      /\.(pdf|jpe?g|png|webp|heic|heif|tiff?|gif|bmp)$/i.test(file.name);

    if (!isValidType) {
      toast.error("Please upload a PDF or image file");
      return;
    }

    // Validate file size
    if (file.size > MAX_SIZE) {
      toast.error(`File size must be less than ${getHumanReadableLimit(STORAGE_BUCKETS.DOCUMENTS)}`);
      return;
    }

    setDroppedFile(file);
    setShowUploadDialog(true);
  }, []);

  // Reset dropped file when dialog closes
  React.useEffect(() => {
    if (!showUploadDialog) {
      setDroppedFile(null);
    }
  }, [showUploadDialog]);

  const handleDelete = (id: string) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = async () => {
    if (!deleteConfirmId) return;

    setIsDeleting(deleteConfirmId);
    try {
      const result = await deleteDocument(deleteConfirmId);
      if (result.success) {
        toast.success("Document deleted successfully");
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to delete document");
      }
    } catch {
      toast.error("An error occurred while deleting the document");
    } finally {
      setIsDeleting(null);
    }
  };

  const handleBulkDelete = (ids: string[]) => {
    setBulkDeleteConfirmIds(ids);
  };

  const confirmBulkDelete = async () => {
    if (!bulkDeleteConfirmIds) return;

    try {
      const result = await bulkDeleteDocuments(bulkDeleteConfirmIds);
      if (result.success) {
        toast.success(`${result.data?.deleted ?? bulkDeleteConfirmIds.length} document${(result.data?.deleted ?? bulkDeleteConfirmIds.length) !== 1 ? "s" : ""} deleted successfully`);
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to delete documents");
      }
    } catch {
      toast.error("An error occurred while deleting the documents");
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
            <p className="text-lg font-medium">Drop file to upload</p>
            <p className="text-sm text-muted-foreground">
              PDF or images up to {getHumanReadableLimit(STORAGE_BUCKETS.DOCUMENTS)}
            </p>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Documents</h1>
          <p className="text-muted-foreground">
            Upload and manage your medical documents.
          </p>
        </div>
        <Button onClick={() => setShowUploadDialog(true)} className="gap-2">
          <IconPlus className="h-4 w-4" />
          Upload Record
        </Button>
      </div>

      {/* Filters */}
      <DocumentFilters />

      {/* Documents List */}
      <DocumentsList
        documents={documents}
        onDelete={handleDelete}
        onBulkDelete={handleBulkDelete}
        onUpload={() => setShowUploadDialog(true)}
      />

      {/* Upload Dialog */}
      <DocumentUploadDialog
        open={showUploadDialog}
        onOpenChange={setShowUploadDialog}
        profileId={profileId}
        authUserId={authUserId}
        initialFile={droppedFile}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={!!deleteConfirmId}
        onOpenChange={(open) => !open && setDeleteConfirmId(null)}
        title="Delete Document"
        description="Are you sure you want to delete this document? This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={confirmDelete}
        isLoading={!!isDeleting}
      />

      {/* Bulk Delete Confirmation Dialog */}
      <ConfirmDialog
        open={!!bulkDeleteConfirmIds}
        onOpenChange={(open) => !open && setBulkDeleteConfirmIds(null)}
        title="Delete Documents"
        description={`Are you sure you want to delete ${bulkDeleteConfirmIds?.length ?? 0} document${(bulkDeleteConfirmIds?.length ?? 0) !== 1 ? "s" : ""}? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={confirmBulkDelete}
      />
    </div>
  );
}
