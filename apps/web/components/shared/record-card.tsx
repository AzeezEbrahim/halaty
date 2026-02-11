"use client";

import * as React from "react";
import { IconDotsVertical } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Card } from "@workspace/ui/components/card";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";

interface RecordCardProps {
  isSelected?: boolean;
  onSelect?: (checked: boolean) => void;
  selectLabel?: string;
  menuContent?: React.ReactNode;
  thumbnail?: React.ReactNode;
  thumbnailOverlay?: React.ReactNode;
  thumbnailClassName?: string;
  headerIcon?: React.ReactNode;
  children: React.ReactNode;
  dimmed?: boolean;
  onClick?: () => void;
  className?: string;
}

export function RecordCard({
  isSelected,
  onSelect,
  selectLabel,
  menuContent,
  thumbnail,
  thumbnailOverlay,
  thumbnailClassName,
  headerIcon,
  children,
  dimmed,
  onClick,
  className,
}: RecordCardProps) {
  const hasThumbnail = !!thumbnail;

  const menu = menuContent ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "h-7 w-7 shrink-0",
            hasThumbnail &&
              "bg-background/80 backdrop-blur-sm hover:bg-background shadow-sm"
          )}
        >
          <IconDotsVertical className="h-3.5 w-3.5" />
          <span className="sr-only">Open menu</span>
        </Button>
      </DropdownMenuTrigger>
      {menuContent}
    </DropdownMenu>
  ) : null;

  const checkbox = onSelect ? (
    <Checkbox
      checked={isSelected}
      onCheckedChange={onSelect}
      aria-label={selectLabel}
      className={cn(
        "bg-background/80 backdrop-blur-sm",
        hasThumbnail &&
          "h-5 w-5 border-2 border-muted-foreground/30 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
      )}
    />
  ) : null;

  const handleCardClick = onClick
    ? (e: React.MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.closest("a, button, input, [role=checkbox]")) return;
        onClick();
      }
    : undefined;

  // ── Thumbnail layout (medication, document, imaging) ──
  if (hasThumbnail) {
    return (
      <Card
        className={cn(
          "group relative overflow-hidden transition-all hover:shadow-md",
          dimmed && "opacity-60",
          isSelected && "ring-2 ring-primary",
          onClick && "cursor-pointer",
          className
        )}
        onClick={handleCardClick}
      >
        {/* Thumbnail area */}
        <div
          className={cn(
            "relative bg-muted/50 overflow-hidden",
            thumbnailClassName ?? "aspect-[3/2]"
          )}
        >
          {thumbnail}

          {/* Top overlay: checkbox + menu */}
          <div className="absolute inset-x-0 top-0 flex items-start justify-between p-2">
            {checkbox ?? <div />}
            {menu}
          </div>

          {/* Extra overlay slot */}
          {thumbnailOverlay}
        </div>

        {/* Content below thumbnail */}
        <div className="px-3 py-2">{children}</div>
      </Card>
    );
  }

  // ── Header-icon layout (case study, share) ──
  return (
    <Card
      className={cn(
        "group relative overflow-hidden transition-all hover:shadow-md",
        dimmed && "opacity-60",
        isSelected && "ring-2 ring-primary",
        onClick && "cursor-pointer",
        className
      )}
      onClick={handleCardClick}
    >
      {/* Selection checkbox */}
      {checkbox && (
        <div className="absolute top-2 start-2 z-10">{checkbox}</div>
      )}

      <div className="p-4">
        {/* Header row: icon + menu */}
        <div className="flex items-start justify-between gap-2 mb-3">
          {headerIcon ?? <div />}
          {menu}
        </div>

        {children}
      </div>
    </Card>
  );
}
