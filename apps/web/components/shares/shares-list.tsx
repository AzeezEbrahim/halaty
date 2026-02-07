"use client";

import * as React from "react";
import Link from "next/link";
import {
  IconShare,
  IconCopy,
  IconEye,
  IconQrcode,
  IconExternalLink,
  IconTrash,
  IconLinkOff,
  IconLink,
  IconClock,
  IconLoader2,
  IconLock,
  IconWorld,
  IconFolder,
  IconDotsVertical,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { EmptyState } from "@/components/empty-state";
import { ShareCard } from "./share-card";
import type { ShareWithCaseStudy } from "@/lib/queries/shares";
import type { ShareGridViewSettings } from "@/app/dashboard/shares/page-client";
import { getExpirationLabel, getShareStatusVariant } from "@/lib/constants/shares";
import type { ViewMode } from "@/components/view-toggle";
import { useLocale } from "@/components/providers/locale-provider";

interface SharesListProps {
  shares: ShareWithCaseStudy[];
  viewMode: ViewMode;
  gridSettings: ShareGridViewSettings;
  onRevoke?: (id: string) => void;
  onDelete?: (id: string) => void;
  onCopyLink?: (shortCode: string) => void;
  onShowQR?: (share: ShareWithCaseStudy) => void;
  isRevoking?: string | null;
  isDeleting?: string | null;
  className?: string;
}

// Reserved for future date formatting needs
function _formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getShareStatus(share: ShareWithCaseStudy): "active" | "expired" | "revoked" {
  if (share.status === "revoked") return "revoked";
  if (share.expires_at && new Date(share.expires_at) < new Date()) return "expired";
  return "active";
}

function getStatusIcon(status: "active" | "expired" | "revoked") {
  switch (status) {
    case "active":
      return <IconLink className="h-3.5 w-3.5" />;
    case "expired":
      return <IconClock className="h-3.5 w-3.5" />;
    case "revoked":
      return <IconLinkOff className="h-3.5 w-3.5" />;
  }
}

export function SharesList({
  shares,
  viewMode,
  gridSettings,
  onRevoke,
  onDelete,
  onCopyLink,
  onShowQR,
  isRevoking,
  isDeleting,
  className,
}: SharesListProps) {
  const { t } = useLocale();

  if (shares.length === 0) {
    return (
      <EmptyState
        icon={<IconShare className="h-10 w-10" />}
        title={t("sharesList.emptyTitle")}
        description={t("sharesList.emptyDescription")}
        action={
          <Button asChild>
            <Link href="/dashboard/shares/new">{t("sharesList.createNewShare")}</Link>
          </Button>
        }
        secondaryAction={
          <Button variant="outline" asChild>
            <Link href="/dashboard/case-studies/new">{t("sharesList.createCaseStudyFirst")}</Link>
          </Button>
        }
      />
    );
  }

  if (viewMode === "grid") {
    return (
      <div className={cn(
        "grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
        className
      )}>
        {shares.map((share) => (
          <ShareCard
            key={share.id}
            share={share}
            settings={gridSettings}
            onRevoke={onRevoke}
            onDelete={onDelete}
            onCopyLink={onCopyLink}
            onShowQR={onShowQR}
            isRevoking={isRevoking === share.id}
            isDeleting={isDeleting === share.id}
          />
        ))}
      </div>
    );
  }

  // List view
  return (
    <div className={cn("space-y-2", className)}>
      {shares.map((share) => {
        const status = getShareStatus(share);
        const variant = getShareStatusVariant(status);
        const isActive = status === "active";
        const isShareRevoking = isRevoking === share.id;
        const isShareDeleting = isDeleting === share.id;

        return (
          <div
            key={share.id}
            className="flex items-center justify-between rounded-lg border p-4 hover:bg-accent/50 transition-colors"
          >
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <IconShare className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/dashboard/shares/${share.id}`}
                  className="font-medium hover:underline truncate block"
                >
                  {share.case_study?.title ?? "Unknown Case Study"}
                </Link>
                <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
                  {share.short_code && (
                    <button
                      onClick={() => onCopyLink?.(share.short_code!)}
                      className="hover:text-foreground flex items-center gap-1 font-mono text-xs"
                    >
                      <IconCopy className="h-3 w-3" />
                      /s/{share.short_code}
                    </button>
                  )}
                  <span className="flex items-center gap-1 text-xs">
                    <IconEye className="h-3 w-3" />
                    {share.view_count} {t("sharesList.views")}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Access type */}
              {share.requires_password ? (
                <Badge variant="secondary" className="text-xs gap-1 hidden sm:flex">
                  <IconLock className="h-3 w-3" />
                  {t("sharesList.password")}
                </Badge>
              ) : (
                <Badge variant="outline" className="text-xs gap-1 hidden sm:flex">
                  <IconWorld className="h-3 w-3" />
                  {t("sharesList.public")}
                </Badge>
              )}

              {/* Expiration */}
              <span className="text-xs text-muted-foreground hidden md:block whitespace-nowrap">
                {getExpirationLabel(share.expires_at)}
              </span>

              {/* Status badge */}
              <Badge variant={variant} className="text-xs gap-1 capitalize whitespace-nowrap">
                {getStatusIcon(status)}
                {t(`dataTable.status.${status}`)}
              </Badge>

              {/* Quick actions */}
              <div className="flex items-center gap-1">
                {share.short_code && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => onCopyLink?.(share.short_code!)}
                  >
                    <IconCopy className="h-4 w-4" />
                    <span className="sr-only">{t("dataTable.actions.copyLink")}</span>
                  </Button>
                )}

                {/* More actions dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8">
                      <IconDotsVertical className="h-4 w-4" />
                      <span className="sr-only">{t("common.more")}</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {share.short_code && (
                      <>
                        <DropdownMenuItem onClick={() => onShowQR?.(share)}>
                          <IconQrcode className="me-2 h-4 w-4" />
                          {t("dataTable.actions.showQR")}
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href={`/s/${share.short_code}`} target="_blank">
                            <IconExternalLink className="me-2 h-4 w-4" />
                            {t("dataTable.actions.openLink")}
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                      </>
                    )}
                    <DropdownMenuItem asChild>
                      <Link href={`/dashboard/shares/${share.id}`}>
                        <IconEye className="me-2 h-4 w-4" />
                        {t("dataTable.actions.viewDetails")}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href={`/dashboard/case-studies/${share.case_study_id}`}>
                        <IconFolder className="me-2 h-4 w-4" />
                        {t("dataTable.actions.viewCaseStudy")}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {isActive && (
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => onRevoke?.(share.id)}
                        disabled={isShareRevoking}
                      >
                        {isShareRevoking ? (
                          <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                        ) : (
                          <IconLinkOff className="me-2 h-4 w-4" />
                        )}
                        {t("dataTable.actions.revoke")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => onDelete?.(share.id)}
                      disabled={isShareDeleting}
                    >
                      {isShareDeleting ? (
                        <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                      ) : (
                        <IconTrash className="me-2 h-4 w-4" />
                      )}
                      {t("dataTable.actions.delete")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
