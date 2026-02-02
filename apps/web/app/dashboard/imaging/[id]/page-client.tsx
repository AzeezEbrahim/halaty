"use client";

import * as React from "react";
import { IconRadar, IconCalendar, IconEdit } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { useBreadcrumb } from "@/components/breadcrumb-context";
import { DicomViewer } from "@/components/imaging/dicom-viewer";
import { ImagingEditDialog } from "@/components/imaging/imaging-edit-dialog";
import { IMAGING_MODALITY_LABELS } from "@/lib/constants/imaging";
import type { ImagingStudyWithDetails } from "@/lib/queries/imaging";

interface ImagingDetailClientProps {
  study: ImagingStudyWithDetails;
  instanceUrls: string[];
  isEditMode: boolean;
}

function formatDate(dateString: string | null): string {
  if (!dateString) return "Not specified";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function ImagingDetailClient({
  study,
  instanceUrls,
  isEditMode: initialEditMode,
}: ImagingDetailClientProps) {
  const { setDynamicLabel, clearDynamicLabel } = useBreadcrumb();
  const [isEditDialogOpen, setIsEditDialogOpen] = React.useState(initialEditMode);

  // Sync edit mode with URL parameter (for backwards compatibility)
  React.useEffect(() => {
    if (initialEditMode) {
      setIsEditDialogOpen(true);
    }
  }, [initialEditMode]);

  // Set breadcrumb label for study ID
  React.useEffect(() => {
    setDynamicLabel(study.id, study.title || "Imaging Study");
    return () => clearDynamicLabel(study.id);
  }, [study.id, study.title, setDynamicLabel, clearDynamicLabel]);

  const modalityLabel = IMAGING_MODALITY_LABELS[study.modality] ?? study.modality;
  const instanceCount = study.series.reduce(
    (sum, s) => sum + s.instances.length,
    0
  );

  return (
    <>
      {/* DICOM Viewer */}
      <div className="min-h-[600px] rounded-lg overflow-hidden bg-black">
        <DicomViewer fileUrls={instanceUrls} className="h-full" />
      </div>

      {/* Study Info Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <IconRadar className="h-5 w-5" />
            Study Information
          </CardTitle>
          <CardDescription>Details about this imaging study</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">Modality</p>
              <p className="font-medium">{modalityLabel}</p>
            </div>
            {study.body_part && (
              <div>
                <p className="text-muted-foreground">Body Part</p>
                <p className="font-medium">{study.body_part}</p>
              </div>
            )}
            <div>
              <p className="text-muted-foreground">Series</p>
              <p className="font-medium">{study.series.length}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Images</p>
              <p className="font-medium">{instanceCount}</p>
            </div>
            {study.study_date && (
              <div className="col-span-2">
                <p className="text-muted-foreground flex items-center gap-1">
                  <IconCalendar className="h-3.5 w-3.5" />
                  Study Date
                </p>
                <p className="font-medium">{formatDate(study.study_date)}</p>
              </div>
            )}
          </div>

          <div className="pt-4 border-t">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setIsEditDialogOpen(true)}
            >
              <IconEdit className="mr-2 h-4 w-4" />
              Edit Details
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <ImagingEditDialog
        study={study}
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
      />
    </>
  );
}
