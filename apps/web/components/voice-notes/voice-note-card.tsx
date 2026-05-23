"use client";

import * as React from "react";
import {
  IconMicrophone,
  IconPencil,
  IconTrash,
  IconPlayerPlay,
  IconPlayerPause,
} from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@workspace/ui/components/dropdown-menu";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { RecordCard } from "@/components/shared/record-card";
import type { VoiceNote } from "@/lib/queries/voice-notes";
import { useLocale } from "@/components/providers/locale-provider";

interface VoiceNoteCardProps {
  voiceNote: VoiceNote;
  isSelected?: boolean;
  onSelect?: (checked: boolean) => void;
  isPlaying?: boolean;
  onPlay?: (noteId: string, filePath: string) => void;
  onRename?: (note: VoiceNote) => void;
  onDelete?: (id: string) => void;
}

function formatDuration(seconds: number | null): string {
  if (!seconds) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function formatDate(dateString: string, locale: string = "en"): string {
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function VoiceNoteCard({
  voiceNote,
  isSelected = false,
  onSelect,
  isPlaying = false,
  onPlay,
  onRename,
  onDelete,
}: VoiceNoteCardProps) {
  const { t, locale } = useLocale();

  const menuContent = (
    <DropdownMenuContent align="end">
      <DropdownMenuItem onClick={() => onRename?.(voiceNote)}>
        <IconPencil className="me-2 h-4 w-4" />
        {t("voiceNotes.rename")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onClick={() => onDelete?.(voiceNote.id)}
        className="text-destructive focus:text-destructive"
      >
        <IconTrash className="me-2 h-4 w-4" />
        {t("common.delete")}
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  return (
    <RecordCard
      isSelected={isSelected}
      onSelect={onSelect}
      selectLabel={`Select ${voiceNote.title}`}
      menuContent={menuContent}
      headerIcon={
        <div className={cn(
          "flex h-10 w-10 items-center justify-center rounded-lg",
          isPlaying ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
        )}>
          <IconMicrophone className="h-5 w-5" />
        </div>
      }
    >
      {/* Title */}
      <h3 className="font-semibold text-sm truncate mb-2" dir="auto">
        {voiceNote.title}
      </h3>

      {/* Duration + Play */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <Badge variant="secondary" className="font-mono text-xs">
          {formatDuration(voiceNote.duration_seconds)}
        </Badge>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "h-8 w-8",
            isPlaying && "text-primary"
          )}
          onClick={() => onPlay?.(voiceNote.id, voiceNote.file_path)}
        >
          {isPlaying ? (
            <IconPlayerPause className="h-4 w-4" />
          ) : (
            <IconPlayerPlay className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* Date */}
      <p className="text-xs text-muted-foreground">
        {formatDate(voiceNote.created_at, locale)}
      </p>
    </RecordCard>
  );
}
