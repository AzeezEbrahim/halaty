"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  IconCalendar,
  IconDotsVertical,
  IconEye,
  IconEdit,
  IconTrash,
  IconDownload,
  IconLoader2,
  IconCircleCheckFilled,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { useFileDownload } from "@/components/shared/download-button";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import type { ImagingStudy } from "@/lib/queries/imaging";
import { IMAGING_MODALITY_LABELS } from "@/lib/constants/imaging";
import type { ImagingGridViewSettings } from "@/components/imaging/imaging-list";
import { useLocale } from "@/components/providers/locale-provider";
import { RecordCard } from "@/components/shared/record-card";
import { FileTypeIcon } from "@/components/shared/file-type-icon";

interface ImagingCardProps {
  study: ImagingStudy;
  viewMode?: "grid" | "list";
  settings?: ImagingGridViewSettings;
  isSelected?: boolean;
  onSelect?: (checked: boolean) => void;
  onDelete?: (id: string) => void;
  className?: string;
}

function formatDate(dateString: string | null): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function ImagingThumbnail({ studyId, size = "sm" }: { studyId: string; size?: "sm" | "lg" }) {
  const [hasError, setHasError] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(true);

  const dimensions = size === "lg" ? { w: "w-full", h: "h-32", px: 128 } : { w: "w-10", h: "h-10", px: 40 };

  if (hasError) {
    return (
      <div className={cn(
        "flex shrink-0 items-center justify-center bg-muted",
        size === "lg" ? "w-full h-32" : "w-10 h-10 rounded-lg"
      )}>
        <FileTypeIcon type="imaging" size={size === "lg" ? "lg" : "md"} />
      </div>
    );
  }

  return (
    <div className={cn(
      "relative shrink-0 overflow-hidden bg-black",
      size === "lg" ? "w-full h-32" : "w-10 h-10 rounded-lg"
    )}>
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted">
          <FileTypeIcon type="imaging" size={size === "lg" ? "lg" : "md"} className="animate-pulse" />
        </div>
      )}
      <Image
        src={`/api/imaging/${studyId}/thumbnail`}
        alt="Scan preview"
        width={dimensions.px}
        height={dimensions.px}
        className={cn(
          "h-full w-full object-contain transition-opacity",
          isLoading ? "opacity-0" : "opacity-100"
        )}
        onLoad={() => setIsLoading(false)}
        onError={() => {
          setHasError(true);
          setIsLoading(false);
        }}
        unoptimized
      />
    </div>
  );
}

export function ImagingCard({
  study,
  viewMode = "grid",
  settings,
  isSelected = false,
  onSelect,
  onDelete,
  className,
}: ImagingCardProps) {
  const { t } = useLocale();
  const modalityLabel = IMAGING_MODALITY_LABELS[study.modality] ?? study.modality;
  const dl = useFileDownload({
    url: `/api/imaging/${study.id}/download`,
    filename: `${study.title || "imaging-study"}.zip`,
  });

  // Default settings if not provided
  const showModality = settings?.showModality ?? true;
  const showDate = settings?.showDate ?? true;
  const showBodyPart = settings?.showBodyPart ?? true;
  const showImageCount = settings?.showImageCount ?? true;

  const gridMenuContent = (
    <DropdownMenuContent align="end">
      <DropdownMenuItem asChild>
        <Link href={`/dashboard/imaging/${study.id}`}>
          <IconEye className="me-2 h-4 w-4" />
          {t("cardActions.view")}
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href={`/dashboard/imaging/${study.id}?edit=true`}>
          <IconEdit className="me-2 h-4 w-4" />
          {t("cardActions.edit")}
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={dl.download}
        disabled={dl.status === "downloading"}
      >
        {dl.status === "idle" && <IconDownload className="me-2 h-4 w-4" />}
        {dl.status === "downloading" && <IconLoader2 className="me-2 h-4 w-4 animate-spin" />}
        {dl.status === "downloaded" && <IconCircleCheckFilled className="me-2 h-4 w-4 text-green-500" />}
        {dl.status === "downloading"
          ? `${dl.progress}%`
          : dl.status === "downloaded"
            ? "Done"
            : t("dataTable.actions.download")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        className="text-destructive focus:text-destructive"
        onClick={() => onDelete?.(study.id)}
      >
        <IconTrash className="me-2 h-4 w-4" />
        {t("cardActions.delete")}
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  if (viewMode === "list") {
    return (
      <div
        className={cn(
          "flex items-center gap-4 rounded-lg border bg-card p-4 transition-colors hover:bg-accent/50",
          className
        )}
      >
        <ImagingThumbnail studyId={study.id} size="sm" />

        <div className="flex-1 min-w-0">
          <Link
            href={`/dashboard/imaging/${study.id}`}
            className="font-medium hover:underline truncate block"
            dir="auto"
          >
            {study.title}
          </Link>
          <div className="flex items-center gap-2 sm:gap-4 text-sm text-muted-foreground mt-0.5 flex-wrap">
            <Badge variant="secondary" className="text-xs">
              {modalityLabel}
            </Badge>
            {study.study_date && (
              <span className="flex items-center gap-1">
                <IconCalendar className="h-3.5 w-3.5" />
                {formatDate(study.study_date)}
              </span>
            )}
            {study.body_part && (
              <span className="truncate" dir="auto">{study.body_part}</span>
            )}
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          {study.image_count > 0 && (
            <span className="text-sm text-muted-foreground">
              {study.image_count} {study.image_count !== 1 ? t("cardActions.images") : t("cardActions.image")}
            </span>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <IconDotsVertical className="h-4 w-4" />
                <span className="sr-only">{t("cardActions.openMenu")}</span>
              </Button>
            </DropdownMenuTrigger>
            {gridMenuContent}
          </DropdownMenu>
        </div>
      </div>
    );
  }

  // Grid view — uses RecordCard
  return (
    <RecordCard
      isSelected={isSelected}
      onSelect={onSelect}
      selectLabel={`Select ${study.title}`}
      className={className}
      menuContent={gridMenuContent}
      thumbnail={<ImagingThumbnail studyId={study.id} size="lg" />}
      thumbnailClassName="h-32"
    >
      {/* Header with modality badge */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">
          {modalityLabel}
        </Badge>
      </div>

      {/* Title */}
      <Link
        href={`/dashboard/imaging/${study.id}`}
        className="font-medium hover:underline line-clamp-2 text-sm mb-2 block"
      >
        {study.title}
      </Link>

      {/* Metadata */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {showDate && study.study_date && (
          <span className="flex items-center gap-1">
            <IconCalendar className="h-3 w-3" />
            {formatDate(study.study_date)}
          </span>
        )}
        {showBodyPart && study.body_part && (
          <span className="truncate max-w-[100px]" dir="auto">{study.body_part}</span>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between mt-3 pt-3 border-t text-xs text-muted-foreground">
        <span>{study.modality}</span>
        {showImageCount && (
          <span>
            {study.image_count > 0
              ? `${study.image_count} ${study.image_count !== 1 ? t("cardActions.images") : t("cardActions.image")}`
              : t("cardActions.noImages")}
          </span>
        )}
      </div>
    </RecordCard>
  );
}
