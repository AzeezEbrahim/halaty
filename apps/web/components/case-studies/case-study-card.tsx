"use client";

import * as React from "react";
import Link from "next/link";
import {
  IconFolder,
  IconCalendar,
  IconFileDescription,
  IconPhoto,
  IconEye,
  IconPencil,
  IconTrash,
  IconDotsVertical,
  IconShare,
  IconCopy,
  IconLink,
  IconLinkOff,
  IconLoader2,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import {
  Card,
  CardContent,
} from "@workspace/ui/components/card";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import type { CaseStudyWithShareInfo } from "@/lib/queries/case-studies";
import type { CaseStudyGridViewSettings } from "@/app/dashboard/case-studies/page-client";
import { useLocale } from "@/components/providers/locale-provider";

interface CaseStudyCardProps {
  caseStudy: CaseStudyWithShareInfo;
  settings: CaseStudyGridViewSettings;
  isSelected?: boolean;
  onSelect?: (checked: boolean) => void;
  onDelete?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  isDuplicating?: boolean;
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

function getShareStatusBadge(
  status: 'active' | 'expired' | 'revoked' | null,
  activeCount: number,
  t: (key: string, params?: Record<string, string | number>) => string
) {
  if (status === 'active' && activeCount > 0) {
    return (
      <Badge variant="default" className="text-[10px] px-1.5 py-0 h-4 gap-1">
        <IconLink className="h-3 w-3" />
        {t("shareStatus.shared")} ({activeCount})
      </Badge>
    );
  }
  if (status === 'expired') {
    return (
      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 gap-1">
        <IconLinkOff className="h-3 w-3" />
        {t("shareStatus.expired")}
      </Badge>
    );
  }
  if (status === 'revoked') {
    return (
      <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 gap-1 text-muted-foreground">
        <IconLinkOff className="h-3 w-3" />
        {t("shareStatus.revoked")}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 text-muted-foreground">
      {t("shareStatus.notShared")}
    </Badge>
  );
}

export function CaseStudyCard({
  caseStudy,
  settings,
  isSelected = false,
  onSelect,
  onDelete,
  onDuplicate,
  isDuplicating = false,
  className,
}: CaseStudyCardProps) {
  const { t } = useLocale();

  return (
    <Card className={cn(
      "group relative overflow-hidden transition-all hover:shadow-md",
      isSelected && "ring-2 ring-primary",
      className
    )}>
      {/* Selection checkbox */}
      {onSelect && (
        <div className="absolute top-2 start-2 z-10">
          <Checkbox
            checked={isSelected}
            onCheckedChange={onSelect}
            aria-label={`Select ${caseStudy.title}`}
            className="bg-background/80 backdrop-blur-sm"
          />
        </div>
      )}

      <CardContent className="p-4">
        {/* Header with icon and menu */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <IconFolder className="h-5 w-5" />
          </div>

          {/* Actions dropdown menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <IconDotsVertical className="h-4 w-4" />
                <span className="sr-only">{t("cardActions.openMenu")}</span>
              </Button>
            </DropdownMenuTrigger>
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
                onClick={() => onDuplicate?.(caseStudy.id)}
                disabled={isDuplicating}
              >
                {isDuplicating ? (
                  <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                ) : (
                  <IconCopy className="me-2 h-4 w-4" />
                )}
                {t("cardActions.duplicate")}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => onDelete?.(caseStudy.id)}
              >
                <IconTrash className="me-2 h-4 w-4" />
                {t("cardActions.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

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
                <IconFileDescription className="h-3 w-3" />
                <span>0</span>
              </span>
              <span className="flex items-center gap-1">
                <IconPhoto className="h-3 w-3" />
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

        {/* Share status badge */}
        {settings.showShareStatus && (
          <div className="mt-3 pt-3 border-t">
            {getShareStatusBadge(caseStudy.latest_share_status, caseStudy.active_shares_count, t)}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
