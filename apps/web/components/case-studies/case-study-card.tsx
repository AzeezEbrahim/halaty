"use client";

import * as React from "react";
import Link from "next/link";
import {
  IconPresentation,
  IconCalendar,
  IconFolder,
  IconRadioactive,
  IconEye,
  IconPencil,
  IconTrash,
  IconShare,
} from "@tabler/icons-react";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@workspace/ui/components/dropdown-menu";
import type { CaseStudyWithShareInfo } from "@/lib/queries/case-studies";

export interface CaseStudyGridViewSettings {
  showDescription: boolean;
  showRecordCount: boolean;
  showCreatedDate: boolean;
}
import { useLocale } from "@/components/providers/locale-provider";
import { RecordCard } from "@/components/shared/record-card";

interface CaseStudyCardProps {
  caseStudy: CaseStudyWithShareInfo;
  settings: CaseStudyGridViewSettings;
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

export function CaseStudyCard({
  caseStudy,
  settings,
  isSelected = false,
  onSelect,
  onDelete,
  className,
}: CaseStudyCardProps) {
  const { t } = useLocale();

  return (
    <RecordCard
      isSelected={isSelected}
      onSelect={onSelect}
      selectLabel={`Select ${caseStudy.title}`}
      className={className}
      headerIcon={
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <IconPresentation className="h-5 w-5" />
        </div>
      }
      menuContent={
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/case-studies/${caseStudy.id}`}>
              <IconEye className="me-2 h-4 w-4" />
              {t("cardActions.view")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/case-studies/${caseStudy.id}/edit`}>
              <IconPencil className="me-2 h-4 w-4" />
              {t("cardActions.edit")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/shares/new?caseStudyId=${caseStudy.id}`}>
              <IconShare className="me-2 h-4 w-4" />
              {t("cardActions.share")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onClick={() => onDelete?.(caseStudy.id)}
          >
            <IconTrash className="me-2 h-4 w-4" />
            {t("cardActions.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      }
    >
      {/* Title */}
      <Link
        href={`/dashboard/case-studies/${caseStudy.id}`}
        className="font-medium hover:underline line-clamp-1 text-sm block mb-1"
      >
        {caseStudy.title}
      </Link>

      {/* Description */}
      {settings.showDescription && caseStudy.description && (
        <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
          {caseStudy.description}
        </p>
      )}

      {/* Metadata */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {settings.showRecordCount && (
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1">
              <IconFolder className="h-3 w-3" />
              <span>0</span>
            </span>
            <span className="flex items-center gap-1">
              <IconRadioactive className="h-3 w-3" />
              <span>0</span>
            </span>
          </div>
        )}

        {settings.showCreatedDate && caseStudy.created_at && (
          <span className="flex items-center gap-1">
            <IconCalendar className="h-3 w-3" />
            {formatDate(caseStudy.created_at)}
          </span>
        )}
      </div>

    </RecordCard>
  );
}
