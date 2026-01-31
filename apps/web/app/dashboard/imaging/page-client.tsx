"use client";

import * as React from "react";
import { IconPlus } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { ImagingFilters } from "@/components/imaging/imaging-filters";
import { ImagingList } from "@/components/imaging/imaging-list";
import { ImagingUploadDialog } from "@/components/imaging/imaging-upload-dialog";
import { deleteImagingStudy } from "@/lib/actions/imaging";
import type { ImagingStudy } from "@/lib/queries/imaging";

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
  const [showUploadDialog, setShowUploadDialog] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this imaging study?")) {
      return;
    }

    setIsDeleting(id);
    try {
      const result = await deleteImagingStudy(id);
      if (result.success) {
        toast.success("Imaging study deleted successfully");
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to delete imaging study");
      }
    } catch {
      toast.error("An error occurred while deleting the imaging study");
    } finally {
      setIsDeleting(null);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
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
        onUpload={() => setShowUploadDialog(true)}
      />

      {/* Upload Dialog */}
      <ImagingUploadDialog
        open={showUploadDialog}
        onOpenChange={setShowUploadDialog}
        profileId={profileId}
        authUserId={authUserId}
      />
    </div>
  );
}
