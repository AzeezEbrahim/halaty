"use client";

import * as React from "react";
import { IconMicrophone } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { EmptyState } from "@/components/empty-state";
import { useLocale } from "@/components/providers/locale-provider";
import { VoiceNotesDataTable } from "./voice-notes-data-table";
import type { VoiceNote } from "@/lib/queries/voice-notes";

interface VoiceNotesListProps {
  voiceNotes: VoiceNote[];
  playingId?: string | null;
  onPlay?: (noteId: string, filePath: string) => void;
  onRename?: (note: VoiceNote) => void;
  onDelete?: (id: string) => void;
  onAddNew?: () => void;
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  className?: string;
}

export function VoiceNotesList({
  voiceNotes,
  playingId,
  onPlay,
  onRename,
  onDelete,
  onAddNew,
  selectedIds: controlledSelectedIds,
  onSelectionChange,
  className,
}: VoiceNotesListProps) {
  const { t } = useLocale();
  const [localSelectedIds, setLocalSelectedIds] = React.useState<Set<string>>(new Set());
  const selectedIds = controlledSelectedIds ?? localSelectedIds;
  const setSelectedIds = onSelectionChange ?? setLocalSelectedIds;

  if (voiceNotes.length === 0) {
    return (
      <EmptyState
        icon={<IconMicrophone className="h-12 w-12" />}
        title={t("voiceNotes.empty")}
        description={t("voiceNotes.emptyDesc")}
        action={
          onAddNew
            ? { label: t("voiceNotes.newRecording"), onClick: onAddNew }
            : undefined
        }
        className={className}
      />
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      <VoiceNotesDataTable
        voiceNotes={voiceNotes}
        playingId={playingId}
        onPlay={onPlay}
        onRename={onRename}
        onDelete={onDelete}
        selectedIds={Array.from(selectedIds)}
        onSelectionChange={(ids) => setSelectedIds(new Set(ids))}
      />
    </div>
  );
}
