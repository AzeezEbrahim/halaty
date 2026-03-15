"use client";

import * as React from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ar, enUS } from "date-fns/locale";
import { IconMicrophone, IconChevronRight } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Badge } from "@workspace/ui/components/badge";
import { useLocale } from "@/components/providers/locale-provider";
import type { VoiceNote } from "@/lib/queries/voice-notes";

interface RecentVoiceNotesListProps {
  voiceNotes: VoiceNote[];
  className?: string;
}

function formatDuration(seconds: number | null): string {
  if (!seconds) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function RecentVoiceNotesList({
  voiceNotes,
  className,
}: RecentVoiceNotesListProps) {
  const { t, locale } = useLocale();
  const dateLocale = locale === "ar" ? ar : enUS;

  if (voiceNotes.length === 0) {
    return (
      <div className={cn("text-center py-8 text-muted-foreground", className)}>
        <IconMicrophone className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p className="text-sm">{t("voiceNotes.empty")}</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-1", className)}>
      {voiceNotes.map((note) => (
        <Link
          key={note.id}
          href="/dashboard/voice-notes"
          className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors group"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <IconMicrophone className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h4 className="font-medium truncate text-sm" dir="auto">{note.title}</h4>
              <Badge variant="secondary" className="text-xs shrink-0 font-mono">
                {formatDuration(note.duration_seconds)}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground" suppressHydrationWarning>
              {formatDistanceToNow(new Date(note.created_at), { addSuffix: true, locale: dateLocale })}
            </p>
          </div>
          <IconChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity rtl:rotate-180" />
        </Link>
      ))}
    </div>
  );
}
