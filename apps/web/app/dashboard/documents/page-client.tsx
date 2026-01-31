"use client";

import * as React from "react";
import { IconPlus } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { DocumentFilters } from "@/components/documents/document-filters";
import { DocumentsList } from "@/components/documents/documents-list";
import { DocumentUploadDialog } from "@/components/documents/document-upload-dialog";
import { deleteDocument } from "@/lib/actions/documents";
import type { Document } from "@/lib/queries/documents";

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

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this document?")) {
      return;
    }

    setIsDeleting(id);
    try {
      const result = await deleteDocument(id);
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

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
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
          Upload Document
        </Button>
      </div>

      {/* Filters */}
      <DocumentFilters />

      {/* Documents List */}
      <DocumentsList
        documents={documents}
        onDelete={handleDelete}
        onUpload={() => setShowUploadDialog(true)}
      />

      {/* Upload Dialog */}
      <DocumentUploadDialog
        open={showUploadDialog}
        onOpenChange={setShowUploadDialog}
        profileId={profileId}
        authUserId={authUserId}
      />
    </div>
  );
}
