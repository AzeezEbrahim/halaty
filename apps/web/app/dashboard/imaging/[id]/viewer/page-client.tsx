"use client";

import { IconAlertTriangle } from "@tabler/icons-react";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { useBreadcrumbLabel } from "@/components/breadcrumb-context";
import { OhifIframeViewer } from "@/components/imaging/ohif-iframe-viewer";
import { useLocale } from "@/components/providers/locale-provider";

interface ViewerClientProps {
  studyId: string;
  studyTitle: string;
  iframeSrc: string;
  studyInstanceUid: string;
}

export function ViewerClient({ studyId, studyTitle, iframeSrc, studyInstanceUid }: ViewerClientProps) {
  const { t } = useLocale();
  useBreadcrumbLabel(studyId, studyTitle);

  return (
    <div className="flex flex-1 flex-col h-full">
      <OhifIframeViewer src={iframeSrc} studyTitle={studyTitle} studyInstanceUid={studyInstanceUid} />
      <div className="px-2 pb-2">
        <Alert variant="default" className="border-amber-200/50 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20">
          <IconAlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-500" />
          <AlertDescription className="text-xs text-muted-foreground leading-relaxed">
            {t("imagingDetail.disclaimerText")}
          </AlertDescription>
        </Alert>
      </div>
    </div>
  );
}
