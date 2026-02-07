"use client";

import * as React from "react";
import Link from "next/link";
import {
  IconFile,
  IconFileTypePdf,
  IconPhoto,
  IconCalendar,
  IconBuilding,
  IconStethoscope,
  IconEye,
  IconPencil,
  IconTrash,
} from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@workspace/ui/components/dropdown-menu";
import type { Document } from "@/lib/queries/documents";
import { useLocale } from "@/components/providers/locale-provider";
import { RecordCard } from "@/components/shared/record-card";

export interface GridViewSettings {
  showThumbnail: boolean;
  showDocumentType: boolean;
  showHospital: boolean;
  showDoctor: boolean;
  showDate: boolean;
  showTags: boolean;
}

export const defaultGridViewSettings: GridViewSettings = {
  showThumbnail: true,
  showDocumentType: true,
  showHospital: true,
  showDoctor: true,
  showDate: false,
  showTags: false,
};

interface DocumentGridCardProps {
  document: Document;
  settings: GridViewSettings;
  isSelected?: boolean;
  onSelect?: (checked: boolean) => void;
  onDelete?: (id: string) => void;
  className?: string;
}

const formatIcons: Record<string, React.ElementType> = {
  pdf: IconFileTypePdf,
  jpg: IconPhoto,
  png: IconPhoto,
  jpeg: IconPhoto,
  webp: IconPhoto,
  heic: IconPhoto,
  heif: IconPhoto,
  tiff: IconPhoto,
  gif: IconPhoto,
  bmp: IconPhoto,
};

function formatDate(dateString: string | null): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function DocumentGridCard({
  document,
  settings,
  isSelected = false,
  onSelect,
  onDelete,
  className,
}: DocumentGridCardProps) {
  const { t } = useLocale();
  const FormatIcon = formatIcons[document.file_format] ?? IconFile;
  const [thumbnailError, setThumbnailError] = React.useState(false);

  const isImageFormat = ["jpg", "jpeg", "png", "webp", "gif", "bmp"].includes(
    document.file_format.toLowerCase()
  );

  const canHavePreview = document.thumbnail_path || isImageFormat;
  const thumbnailUrl = canHavePreview ? `/api/documents/${document.id}/thumbnail` : null;

  const menuContent = (
    <DropdownMenuContent align="end">
      <DropdownMenuItem asChild>
        <Link href={`/dashboard/documents/${document.id}`}>
          <IconEye className="me-2 h-4 w-4" />
          {t("cardActions.view")}
        </Link>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <Link href={`/dashboard/documents/${document.id}?edit=true`}>
          <IconPencil className="me-2 h-4 w-4" />
          {t("cardActions.edit")}
        </Link>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        className="text-destructive focus:text-destructive"
        onClick={() => onDelete?.(document.id)}
      >
        <IconTrash className="me-2 h-4 w-4" />
        {t("cardActions.delete")}
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  // When thumbnails are shown, use the thumbnail layout
  if (settings.showThumbnail) {
    return (
      <RecordCard
        isSelected={isSelected}
        onSelect={onSelect}
        selectLabel={`Select ${document.title}`}
        className={className}
        menuContent={menuContent}
        thumbnail={
          <Link href={`/dashboard/documents/${document.id}`} className="block h-full">
            {thumbnailUrl && !thumbnailError ? (
              <img
                src={thumbnailUrl}
                alt={document.title}
                className="absolute inset-0 w-full h-full object-cover transition-transform group-hover:scale-105"
                onError={() => setThumbnailError(true)}
                loading="lazy"
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-muted-foreground">
                <FormatIcon className="h-8 w-8" />
                <span className="text-[10px] uppercase font-medium">{document.file_format}</span>
              </div>
            )}

            {/* Hover overlay */}
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors flex items-center justify-center">
              <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                <Button size="sm" variant="secondary" className="shadow-lg">
                  <IconEye className="h-4 w-4 me-1" />
                  {t("cardActions.view")}
                </Button>
              </div>
            </div>
          </Link>
        }
      >
        {/* Title + metadata */}
        <div className="flex items-start justify-between gap-1 mb-1.5">
          <Link
            href={`/dashboard/documents/${document.id}`}
            className="font-medium hover:underline line-clamp-1 text-sm"
          >
            {document.title}
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {settings.showDocumentType && (
            <Badge variant="secondary" className="uppercase text-[10px] px-1.5 py-0 h-4">
              {document.file_format}
            </Badge>
          )}
          {settings.showDate && document.document_date && (
            <span className="flex items-center gap-1">
              <IconCalendar className="h-3 w-3" />
              {formatDate(document.document_date)}
            </span>
          )}
          {settings.showHospital && document.hospital_name && (
            <span className="flex items-center gap-1 truncate max-w-[100px]">
              <IconBuilding className="h-3 w-3 shrink-0" />
              {document.hospital_name}
            </span>
          )}
          {settings.showDoctor && document.doctor_name && (
            <span className="flex items-center gap-1 truncate max-w-[80px]">
              <IconStethoscope className="h-3 w-3 shrink-0" />
              {document.doctor_name}
            </span>
          )}
          {settings.showTags && document.tags && document.tags.length > 0 && (
            <>
              {document.tags.slice(0, 2).map((tag) => (
                <Badge key={tag} variant="outline" className="text-[10px] px-1.5 py-0 h-4">
                  {tag}
                </Badge>
              ))}
              {document.tags.length > 2 && (
                <span className="text-[10px]">+{document.tags.length - 2}</span>
              )}
            </>
          )}
        </div>
      </RecordCard>
    );
  }

  // No thumbnail — use header-icon layout
  return (
    <RecordCard
      isSelected={isSelected}
      onSelect={onSelect}
      selectLabel={`Select ${document.title}`}
      className={className}
      menuContent={menuContent}
      headerIcon={
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
          <FormatIcon className="h-4 w-4" />
        </div>
      }
    >
      <Link
        href={`/dashboard/documents/${document.id}`}
        className="font-medium hover:underline line-clamp-1 text-sm block mb-1.5"
      >
        {document.title}
      </Link>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {settings.showDocumentType && (
          <Badge variant="secondary" className="uppercase text-[10px] px-1.5 py-0 h-4">
            {document.file_format}
          </Badge>
        )}
        {settings.showDate && document.document_date && (
          <span className="flex items-center gap-1">
            <IconCalendar className="h-3 w-3" />
            {formatDate(document.document_date)}
          </span>
        )}
        {settings.showHospital && document.hospital_name && (
          <span className="flex items-center gap-1 truncate max-w-[100px]">
            <IconBuilding className="h-3 w-3 shrink-0" />
            {document.hospital_name}
          </span>
        )}
        {settings.showDoctor && document.doctor_name && (
          <span className="flex items-center gap-1 truncate max-w-[80px]">
            <IconStethoscope className="h-3 w-3 shrink-0" />
            {document.doctor_name}
          </span>
        )}
        {settings.showTags && document.tags && document.tags.length > 0 && (
          <>
            {document.tags.slice(0, 2).map((tag) => (
              <Badge key={tag} variant="outline" className="text-[10px] px-1.5 py-0 h-4">
                {tag}
              </Badge>
            ))}
            {document.tags.length > 2 && (
              <span className="text-[10px]">+{document.tags.length - 2}</span>
            )}
          </>
        )}
      </div>
    </RecordCard>
  );
}
