"use client";

import * as React from "react";
import Link from "next/link";
import {
  IconRadar,
  IconCalendar,
  IconDotsVertical,
  IconEye,
  IconEdit,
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
import type { ImagingStudy } from "@/lib/queries/imaging";
import { IMAGING_MODALITY_LABELS } from "@/lib/constants/imaging";

interface ImagingCardProps {
  study: ImagingStudy;
  viewMode?: "grid" | "list";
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

export function ImagingCard({
  study,
  viewMode = "grid",
  onDelete,
  className,
}: ImagingCardProps) {
  const modalityLabel = IMAGING_MODALITY_LABELS[study.modality] ?? study.modality;

  if (viewMode === "list") {
    return (
      <div
        className={cn(
          "flex items-center gap-4 rounded-lg border bg-card p-4 transition-colors hover:bg-accent/50",
          className
        )}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <IconRadar className="h-5 w-5" />
        </div>

        <div className="flex-1 min-w-0">
          <Link
            href={`/dashboard/imaging/${study.id}`}
            className="font-medium hover:underline truncate block"
          >
            {study.title}
          </Link>
          <div className="flex items-center gap-4 text-sm text-muted-foreground mt-0.5">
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
              <span className="truncate">{study.body_part}</span>
            )}
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          {study.image_count > 0 && (
            <span className="text-sm text-muted-foreground">
              {study.image_count} image{study.image_count !== 1 ? "s" : ""}
            </span>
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
                <Link href={`/dashboard/imaging/${study.id}`}>
                  <IconEye className="mr-2 h-4 w-4" />
                  View
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/dashboard/imaging/${study.id}?edit=true`}>
                  <IconEdit className="mr-2 h-4 w-4" />
                  Edit
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => onDelete?.(study.id)}
              >
                <IconTrash className="mr-2 h-4 w-4" />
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
            <IconRadar className="h-5 w-5" />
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
                <Link href={`/dashboard/imaging/${study.id}`}>
                  <IconEye className="mr-2 h-4 w-4" />
                  View
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/dashboard/imaging/${study.id}?edit=true`}>
                  <IconEdit className="mr-2 h-4 w-4" />
                  Edit
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => onDelete?.(study.id)}
              >
                <IconTrash className="mr-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <CardTitle className="text-base mt-2">
          <Link
            href={`/dashboard/imaging/${study.id}`}
            className="hover:underline line-clamp-2"
          >
            {study.title}
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="space-y-2 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{modalityLabel}</Badge>
          </div>
          {study.study_date && (
            <div className="flex items-center gap-2">
              <IconCalendar className="h-4 w-4 shrink-0" />
              <span>{formatDate(study.study_date)}</span>
            </div>
          )}
          {study.body_part && (
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Body part:</span>
              <span className="truncate">{study.body_part}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between mt-4 pt-3 border-t text-xs text-muted-foreground">
          <span>{study.modality}</span>
          <span>
            {study.image_count > 0
              ? `${study.image_count} image${study.image_count !== 1 ? "s" : ""}`
              : "No images"}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
