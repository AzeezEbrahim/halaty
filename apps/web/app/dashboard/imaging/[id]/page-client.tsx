"use client";

import * as React from "react";
import { IconRadar, IconCalendar, IconEdit, IconAlertTriangle } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import Link from "next/link";
import { useBreadcrumb } from "@/components/breadcrumb-context";
import { ImagingEditDialog } from "@/components/imaging/imaging-edit-dialog";
import { IMAGING_MODALITY_LABELS } from "@/lib/constants/imaging";
import { useLocale } from "@/components/providers/locale-provider";
import type { ImagingStudyWithDetails } from "@/lib/queries/imaging";

interface ImagingDetailClientProps {
  study: ImagingStudyWithDetails;
  isEditMode: boolean;
}

function formatDate(dateString: string | null, locale: string = "en", notSpecifiedText: string = "Not specified"): string {
  if (!dateString) return notSpecifiedText;
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function ImagingDetailClient({
  study,
  isEditMode: initialEditMode,
}: ImagingDetailClientProps) {
  const { t, locale } = useLocale();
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
    setDynamicLabel(study.id, study.title || t("imagingDetail.imagingStudy"));
    return () => clearDynamicLabel(study.id);
  }, [study.id, study.title, setDynamicLabel, clearDynamicLabel, t]);

  const modalityLabel = IMAGING_MODALITY_LABELS[study.modality] ?? study.modality;
  const instanceCount = study.series.reduce(
    (sum, s) => sum + s.instances.length,
    0
  );

  return (
    <>
      {/* Open Viewer CTA */}
      <div className="min-h-[200px] rounded-lg overflow-hidden bg-black flex items-center justify-center">
        <Link href={`/dashboard/imaging/${study.id}/viewer`}>
          <Button size="lg" className="gap-2">
            <IconRadar className="h-5 w-5" />
            {t("imagingDetail.openViewer")}
          </Button>
        </Link>
      </div>

      {/* Study Info Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <IconRadar className="h-5 w-5" />
            {t("imagingDetail.studyInfo")}
          </CardTitle>
          <CardDescription>{t("imagingDetail.studyInfoDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">{t("imagingDetail.modality")}</p>
              <p className="font-medium">{modalityLabel}</p>
            </div>
            {study.body_part && (
              <div>
                <p className="text-muted-foreground">{t("imagingDetail.bodyPart")}</p>
                <p className="font-medium">{study.body_part}</p>
              </div>
            )}
            <div>
              <p className="text-muted-foreground">{t("imagingDetail.series")}</p>
              <p className="font-medium">{study.series.length}</p>
            </div>
            <div>
              <p className="text-muted-foreground">{t("imagingDetail.images")}</p>
              <p className="font-medium">{instanceCount}</p>
            </div>
            {study.study_date && (
              <div className="col-span-2">
                <p className="text-muted-foreground flex items-center gap-1">
                  <IconCalendar className="h-3.5 w-3.5" />
                  {t("imagingDetail.studyDate")}
                </p>
                <p className="font-medium">{formatDate(study.study_date, locale, t("imagingDetail.notSpecified"))}</p>
              </div>
            )}
          </div>

          <div className="pt-4 border-t">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setIsEditDialogOpen(true)}
            >
              <IconEdit className="me-2 h-4 w-4" />
              {t("imagingDetail.editDetails")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* FDA / Medical Disclaimer */}
      <Alert variant="default" className="border-amber-200/50 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20">
        <IconAlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-500" />
        <AlertDescription className="text-xs text-muted-foreground leading-relaxed">
          {t("imagingDetail.disclaimerText")}
        </AlertDescription>
      </Alert>

      {/* Edit Dialog */}
      <ImagingEditDialog
        study={study}
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
      />
    </>
  );
}
