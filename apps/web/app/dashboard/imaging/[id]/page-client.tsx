"use client";

import * as React from "react";
import {
  IconArrowLeft,
  IconDownload,
  IconEdit,
  IconAlertTriangle,
} from "@tabler/icons-react";
import Link from "next/link";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { useBreadcrumb } from "@/components/breadcrumb-context";
import { ImagingEditDialog } from "@/components/imaging/imaging-edit-dialog";
import { OhifIframeViewer } from "@/components/imaging/ohif-iframe-viewer";
import { IMAGING_MODALITY_LABELS } from "@/lib/constants/imaging";
import { useLocale } from "@/components/providers/locale-provider";
import type { ImagingStudyWithDetails } from "@/lib/queries/imaging";

interface ImagingDetailClientProps {
  study: ImagingStudyWithDetails;
  isEditMode: boolean;
  iframeSrc: string;
  studyInstanceUid: string;
}

function formatDate(dateString: string | null, locale: string = "en", notSpecifiedText: string = "Not specified"): string {
  if (!dateString) return notSpecifiedText;
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function ImagingDetailClient({
  study,
  isEditMode: initialEditMode,
  iframeSrc,
  studyInstanceUid,
}: ImagingDetailClientProps) {
  const { t, locale } = useLocale();
  const { setDynamicLabel, clearDynamicLabel } = useBreadcrumb();
  const [isEditDialogOpen, setIsEditDialogOpen] = React.useState(initialEditMode);

  React.useEffect(() => {
    if (initialEditMode) {
      setIsEditDialogOpen(true);
    }
  }, [initialEditMode]);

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
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header row */}
      <div className="flex items-center gap-3 shrink-0 px-4 pt-3 pb-2 lg:px-6">
        <Button variant="ghost" size="icon" className="shrink-0" asChild>
          <Link href="/dashboard/imaging">
            <IconArrowLeft className="h-5 w-5 rtl:-scale-x-100" />
            <span className="sr-only">Back to imaging</span>
          </Link>
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold truncate">{study.title}</h1>
            <Badge variant="secondary" className="text-xs shrink-0">{modalityLabel}</Badge>
          </div>
          {/* Compact metadata row */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            {study.body_part && (
              <>
                <span>{study.body_part}</span>
                <span>·</span>
              </>
            )}
            <span>{study.series.length} {t("imagingDetail.series").toLowerCase()}</span>
            <span>·</span>
            <span>{instanceCount} {t("imagingDetail.images").toLowerCase()}</span>
            {study.study_date && (
              <>
                <span>·</span>
                <span>{formatDate(study.study_date, locale, t("imagingDetail.notSpecified"))}</span>
              </>
            )}
            <button
              type="button"
              className="inline-flex items-center justify-center h-6 w-6 rounded hover:bg-muted hover:text-foreground transition-colors"
              onClick={() => setIsEditDialogOpen(true)}
            >
              <IconEdit className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <Button variant="outline" size="sm" className="shrink-0" asChild>
          <Link href={`/api/imaging/${study.id}/download`} download>
            <IconDownload className="h-4 w-4 sm:me-2" />
            <span className="hidden sm:inline">Download</span>
          </Link>
        </Button>
      </div>

      {/* OHIF Viewer — contained with padding matching header */}
      <div className="flex-1 min-h-0 px-4 lg:px-6">
        <div className="h-full rounded-lg border overflow-hidden">
          <OhifIframeViewer
            src={iframeSrc}
            studyTitle={study.title}
            studyInstanceUid={studyInstanceUid}
          />
        </div>
      </div>

      {/* Disclaimer below viewer */}
      <div className="flex items-center gap-2 mx-4 lg:mx-6 py-1.5 px-3 shrink-0 rounded-md border border-amber-200/50 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20">
        <IconAlertTriangle className="h-3 w-3 text-amber-600 dark:text-amber-500 shrink-0" />
        <p className="text-[10px] text-amber-700 dark:text-amber-400 leading-tight truncate">
          {t("imagingDetail.disclaimerText")}
        </p>
      </div>

      {/* Edit Dialog */}
      <ImagingEditDialog
        study={study}
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
      />
    </div>
  );
}
