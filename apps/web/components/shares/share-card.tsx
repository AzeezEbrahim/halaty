"use client";

import * as React from "react";
import Link from "next/link";
import {
  IconShare,
  IconFolder,
  IconCalendar,
  IconEye,
  IconCopy,
  IconTrash,
  IconLink,
  IconLinkOff,
  IconClock,
  IconQrcode,
  IconExternalLink,
  IconLoader2,
  IconLock,
  IconWorld,
} from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@workspace/ui/components/dropdown-menu";
import type { ShareWithCaseStudy } from "@/lib/queries/shares";
import type { ShareGridViewSettings } from "@/app/dashboard/shares/page-client";
import { getExpirationLabel, getShareStatusVariant } from "@/lib/constants/shares";
import { RecordCard } from "@/components/shared/record-card";

interface ShareCardProps {
  share: ShareWithCaseStudy;
  settings: ShareGridViewSettings;
  isSelected?: boolean;
  onSelect?: (checked: boolean) => void;
  onRevoke?: (id: string) => void;
  onDelete?: (id: string) => void;
  onCopyLink?: (shortCode: string) => void;
  onShowQR?: (share: ShareWithCaseStudy) => void;
  isRevoking?: boolean;
  isDeleting?: boolean;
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

function getShareStatus(share: ShareWithCaseStudy): "active" | "expired" | "revoked" {
  if (share.status === "revoked") return "revoked";
  if (share.expires_at && new Date(share.expires_at) < new Date()) return "expired";
  return "active";
}

function getStatusIcon(status: "active" | "expired" | "revoked") {
  switch (status) {
    case "active":
      return <IconLink className="h-3 w-3" />;
    case "expired":
      return <IconClock className="h-3 w-3" />;
    case "revoked":
      return <IconLinkOff className="h-3 w-3" />;
  }
}

export function ShareCard({
  share,
  settings,
  isSelected = false,
  onSelect,
  onRevoke,
  onDelete,
  onCopyLink,
  onShowQR,
  isRevoking = false,
  isDeleting = false,
  className,
}: ShareCardProps) {
  const status = getShareStatus(share);
  const variant = getShareStatusVariant(status);
  const isActive = status === "active";

  return (
    <RecordCard
      isSelected={isSelected}
      onSelect={onSelect}
      selectLabel={`Select share for ${share.case_study?.title}`}
      className={className}
      headerIcon={
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <IconShare className="h-5 w-5" />
        </div>
      }
      menuContent={
        <DropdownMenuContent align="end">
          {share.short_code && (
            <>
              <DropdownMenuItem onClick={() => onCopyLink?.(share.short_code!)}>
                <IconCopy className="me-2 h-4 w-4" />
                Copy Link
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onShowQR?.(share)}>
                <IconQrcode className="me-2 h-4 w-4" />
                Show QR Code
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/s/${share.short_code}`} target="_blank">
                  <IconExternalLink className="me-2 h-4 w-4" />
                  Open Link
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/shares/${share.id}`}>
              <IconEye className="me-2 h-4 w-4" />
              View Details
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`/dashboard/case-studies/${share.case_study_id}`}>
              <IconFolder className="me-2 h-4 w-4" />
              View Case Study
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {isActive && (
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={() => onRevoke?.(share.id)}
              disabled={isRevoking}
            >
              {isRevoking ? (
                <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
              ) : (
                <IconLinkOff className="me-2 h-4 w-4" />
              )}
              Revoke
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onClick={() => onDelete?.(share.id)}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
            ) : (
              <IconTrash className="me-2 h-4 w-4" />
            )}
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      }
    >
      {/* Case Study Title */}
      {settings.showCaseStudy && (
        <Link
          href={`/dashboard/shares/${share.id}`}
          className="font-medium hover:underline line-clamp-1 text-sm block mb-1"
        >
          {share.case_study?.title ?? "Unknown Case Study"}
        </Link>
      )}

      {/* Short link */}
      {share.short_code && (
        <button
          onClick={() => onCopyLink?.(share.short_code!)}
          className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 mb-3"
        >
          <IconCopy className="h-3 w-3" />
          <span className="font-mono">/s/{share.short_code}</span>
        </button>
      )}

      {/* Access type badge */}
      <div className="flex items-center gap-2 mb-3">
        {share.requires_password ? (
          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 gap-1">
            <IconLock className="h-3 w-3" />
            Password
          </Badge>
        ) : (
          <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 gap-1">
            <IconWorld className="h-3 w-3" />
            Public
          </Badge>
        )}
      </div>

      {/* Metadata */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {settings.showViews && (
          <span className="flex items-center gap-1">
            <IconEye className="h-3 w-3" />
            {share.view_count} views
          </span>
        )}

        {settings.showExpiration && (
          <span className="flex items-center gap-1">
            <IconClock className="h-3 w-3" />
            {getExpirationLabel(share.expires_at)}
          </span>
        )}

        {settings.showCreatedDate && share.created_at && (
          <span className="flex items-center gap-1">
            <IconCalendar className="h-3 w-3" />
            {formatDate(share.created_at)}
          </span>
        )}
      </div>

      {/* Status badge */}
      {settings.showStatus && (
        <div className="mt-3 pt-3 border-t">
          <Badge variant={variant} className="text-[10px] px-1.5 py-0 h-4 gap-1 capitalize">
            {getStatusIcon(status)}
            {status}
          </Badge>
        </div>
      )}
    </RecordCard>
  );
}
