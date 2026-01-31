"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  IconCalendar,
  IconBuilding,
  IconStethoscope,
  IconFile,
  IconFileTypePdf,
  IconPhoto,
  IconPencil,
  IconTrash,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Separator } from "@workspace/ui/components/separator";
import { DocumentForm } from "@/components/documents/document-form";
import { deleteDocument } from "@/lib/actions/documents";
import type { Document } from "@/lib/queries/documents";

interface DocumentDetailClientProps {
  document: Document;
  isEditMode: boolean;
}

const formatIcons: Record<string, React.ElementType> = {
  pdf: IconFileTypePdf,
  jpg: IconPhoto,
  png: IconPhoto,
};

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "Unknown size";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateString: string | null): string {
  if (!dateString) return "Not specified";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function DocumentDetailClient({
  document,
  isEditMode: initialEditMode,
}: DocumentDetailClientProps) {
  const router = useRouter();
  const [isEditMode, setIsEditMode] = React.useState(initialEditMode);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const FormatIcon = formatIcons[document.file_format] ?? IconFile;

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to delete this document? This action cannot be undone.")) {
      return;
    }

    setIsDeleting(true);
    try {
      const result = await deleteDocument(document.id);
      if (result.success) {
        toast.success("Document deleted successfully");
        router.push("/dashboard/documents");
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to delete document");
      }
    } catch {
      toast.error("An error occurred while deleting the document");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEditSuccess = () => {
    setIsEditMode(false);
    router.refresh();
  };

  if (isEditMode) {
    return (
      <DocumentForm
        document={document}
        onSuccess={handleEditSuccess}
        onCancel={() => setIsEditMode(false)}
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <FormatIcon className="h-6 w-6" />
            </div>
            <div>
              <CardTitle className="text-lg">Document Details</CardTitle>
              <CardDescription>
                {document.file_format.toUpperCase()} &bull;{" "}
                {formatFileSize(document.file_size_bytes)}
              </CardDescription>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsEditMode(true)}
            >
              <IconPencil className="mr-2 h-4 w-4" />
              Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              <IconTrash className="mr-2 h-4 w-4" />
              {isDeleting ? "Deleting..." : "Delete"}
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Basic Info */}
        <div className="space-y-4">
          <div className="flex items-center gap-3 text-sm">
            <IconCalendar className="h-4 w-4 text-muted-foreground shrink-0" />
            <div>
              <p className="text-muted-foreground">Document Date</p>
              <p className="font-medium">{formatDate(document.document_date)}</p>
            </div>
          </div>

          {document.hospital_name && (
            <div className="flex items-center gap-3 text-sm">
              <IconBuilding className="h-4 w-4 text-muted-foreground shrink-0" />
              <div>
                <p className="text-muted-foreground">Hospital/Clinic</p>
                <p className="font-medium">{document.hospital_name}</p>
              </div>
            </div>
          )}

          {document.doctor_name && (
            <div className="flex items-center gap-3 text-sm">
              <IconStethoscope className="h-4 w-4 text-muted-foreground shrink-0" />
              <div>
                <p className="text-muted-foreground">Doctor</p>
                <p className="font-medium">{document.doctor_name}</p>
              </div>
            </div>
          )}
        </div>

        {/* Tags */}
        {document.tags && document.tags.length > 0 && (
          <>
            <Separator />
            <div>
              <p className="text-sm text-muted-foreground mb-2">Tags</p>
              <div className="flex flex-wrap gap-1">
                {document.tags.map((tag) => (
                  <Badge key={tag} variant="secondary">
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Notes */}
        {document.notes && (
          <>
            <Separator />
            <div>
              <p className="text-sm text-muted-foreground mb-2">Notes</p>
              <p className="text-sm whitespace-pre-wrap">{document.notes}</p>
            </div>
          </>
        )}

        {/* File Info */}
        <Separator />
        <div className="text-xs text-muted-foreground space-y-1">
          <p>
            <span className="font-medium">File name:</span> {document.file_name}
          </p>
          <p>
            <span className="font-medium">Uploaded:</span>{" "}
            {formatDate(document.created_at)}
          </p>
          {document.updated_at !== document.created_at && (
            <p>
              <span className="font-medium">Last modified:</span>{" "}
              {formatDate(document.updated_at)}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
