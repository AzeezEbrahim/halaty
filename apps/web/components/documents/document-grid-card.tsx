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
import { cn } from "@workspace/ui/lib/utils";
import {
  Card,
  CardContent,
} from "@workspace/ui/components/card";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import type { Document } from "@/lib/queries/documents";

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
  onDelete,
  className,
}: DocumentGridCardProps) {
  const FormatIcon = formatIcons[document.file_format] ?? IconFile;
  const [thumbnailError, setThumbnailError] = React.useState(false);

  const isImageFormat = ["jpg", "jpeg", "png", "webp", "gif", "bmp"].includes(
    document.file_format.toLowerCase()
  );

  // Check if document can have a preview (image or has thumbnail)
  const canHavePreview = document.thumbnail_path || isImageFormat;

  // Use proxy URL directly - it returns binary image data
  const thumbnailUrl = canHavePreview ? `/api/documents/${document.id}/thumbnail` : null;

  return (
    <Card className={cn("group relative overflow-hidden", className)}>
      {/* Thumbnail/Preview area */}
      {settings.showThumbnail && (
        <Link href={`/dashboard/documents/${document.id}`} className="block">
          <div className="relative aspect-[3/2] bg-muted overflow-hidden">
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
                  <IconEye className="h-4 w-4 mr-1" />
                  View
                </Button>
              </div>
            </div>
          </div>
        </Link>
      )}

      <CardContent className={cn("p-3", !settings.showThumbnail && "pt-3")}>
        {/* Header with title and menu */}
        <div className="flex items-start justify-between gap-1 mb-1.5">
          <div className="flex-1 min-w-0">
            {!settings.showThumbnail && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-primary/10 text-primary mb-1.5">
                <FormatIcon className="h-4 w-4" />
              </div>
            )}
            <Link
              href={`/dashboard/documents/${document.id}`}
              className="font-medium hover:underline line-clamp-1 text-sm"
            >
              {document.title}
            </Link>
          </div>
          <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity -mr-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              asChild
              title="Edit"
            >
              <Link href={`/dashboard/documents/${document.id}?edit=true`}>
                <IconPencil className="h-3.5 w-3.5" />
                <span className="sr-only">Edit</span>
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={() => onDelete?.(document.id)}
              title="Delete"
            >
              <IconTrash className="h-3.5 w-3.5" />
              <span className="sr-only">Delete</span>
            </Button>
          </div>
        </div>

        {/* Compact metadata - inline style */}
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
      </CardContent>
    </Card>
  );
}
