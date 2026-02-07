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
  IconDotsVertical,
  IconEye,
  IconPencil,
  IconTrash,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import type { Document } from "@/lib/queries/documents";

interface DocumentCardProps {
  document: Document;
  viewMode?: "grid" | "list";
  onDelete?: (id: string) => void;
  className?: string;
}

const formatIcons: Record<string, React.ElementType> = {
  pdf: IconFileTypePdf,
  jpg: IconPhoto,
  png: IconPhoto,
};

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateString: string | null): string {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function DocumentCard({
  document,
  viewMode = "grid",
  onDelete,
  className,
}: DocumentCardProps) {
  const FormatIcon = formatIcons[document.file_format] ?? IconFile;

  if (viewMode === "list") {
    return (
      <div
        className={cn(
          "flex items-center gap-4 rounded-lg border bg-card p-4 transition-colors hover:bg-accent/50",
          className
        )}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <FormatIcon className="h-5 w-5" />
        </div>

        <div className="flex-1 min-w-0">
          <Link
            href={`/dashboard/documents/${document.id}`}
            className="font-medium hover:underline truncate block"
            dir="auto"
          >
            {document.title}
          </Link>
          <div className="flex items-center gap-4 text-sm text-muted-foreground mt-0.5">
            {document.document_date && (
              <span className="flex items-center gap-1">
                <IconCalendar className="h-3.5 w-3.5" />
                {formatDate(document.document_date)}
              </span>
            )}
            {document.hospital_name && (
              <span className="flex items-center gap-1 truncate">
                <IconBuilding className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate" dir="auto">{document.hospital_name}</span>
              </span>
            )}
            <span className="uppercase text-xs">
              {document.file_format} {formatFileSize(document.file_size_bytes)}
            </span>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          {document.tags && document.tags.length > 0 && (
            <div className="hidden md:flex gap-1">
              {document.tags.slice(0, 2).map((tag) => (
                <Badge key={tag} variant="secondary" className="text-xs">
                  {tag}
                </Badge>
              ))}
              {document.tags.length > 2 && (
                <Badge variant="outline" className="text-xs">
                  +{document.tags.length - 2}
                </Badge>
              )}
            </div>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8">
                <IconDotsVertical className="h-4 w-4" />
                <span className="sr-only">Open menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/dashboard/documents/${document.id}`}>
                  <IconEye className="me-2 h-4 w-4" />
                  View
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/dashboard/documents/${document.id}?edit=true`}>
                  <IconPencil className="me-2 h-4 w-4" />
                  Edit
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => onDelete?.(document.id)}
              >
                <IconTrash className="me-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    );
  }

  // Grid view
  return (
    <Card className={cn("group relative overflow-hidden", className)}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <FormatIcon className="h-5 w-5" />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <IconDotsVertical className="h-4 w-4" />
                <span className="sr-only">Open menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/dashboard/documents/${document.id}`}>
                  <IconEye className="me-2 h-4 w-4" />
                  View
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/dashboard/documents/${document.id}?edit=true`}>
                  <IconPencil className="me-2 h-4 w-4" />
                  Edit
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => onDelete?.(document.id)}
              >
                <IconTrash className="me-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <CardTitle className="text-base mt-2">
          <Link
            href={`/dashboard/documents/${document.id}`}
            className="hover:underline line-clamp-2"
          >
            {document.title}
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="space-y-2 text-sm text-muted-foreground">
          {document.document_date && (
            <div className="flex items-center gap-2">
              <IconCalendar className="h-4 w-4 shrink-0" />
              <span>{formatDate(document.document_date)}</span>
            </div>
          )}
          {document.hospital_name && (
            <div className="flex items-center gap-2">
              <IconBuilding className="h-4 w-4 shrink-0" />
              <span className="truncate" dir="auto">{document.hospital_name}</span>
            </div>
          )}
          {document.doctor_name && (
            <div className="flex items-center gap-2">
              <IconStethoscope className="h-4 w-4 shrink-0" />
              <span className="truncate" dir="auto">{document.doctor_name}</span>
            </div>
          )}
        </div>

        {document.tags && document.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-3">
            {document.tags.slice(0, 3).map((tag) => (
              <Badge key={tag} variant="secondary" className="text-xs">
                {tag}
              </Badge>
            ))}
            {document.tags.length > 3 && (
              <Badge variant="outline" className="text-xs">
                +{document.tags.length - 3}
              </Badge>
            )}
          </div>
        )}

        <div className="flex items-center justify-between mt-4 pt-3 border-t text-xs text-muted-foreground">
          <span className="uppercase">{document.file_format}</span>
          <span>{formatFileSize(document.file_size_bytes)}</span>
        </div>
      </CardContent>
    </Card>
  );
}
