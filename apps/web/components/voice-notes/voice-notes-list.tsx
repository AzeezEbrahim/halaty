"use client";

import * as React from "react";
import { IconMicrophone } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { EmptyState } from "@/components/empty-state";
import { useLocale } from "@/components/providers/locale-provider";
import { VoiceNoteCard } from "./voice-note-card";
import { VoiceNotesDataTable } from "./voice-notes-data-table";
import type { ViewMode } from "@/components/view-toggle";
import type { VoiceNote } from "@/lib/queries/voice-notes";

interface VoiceNotesListProps {
  voiceNotes: VoiceNote[];
  viewMode: ViewMode;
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
  viewMode,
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

  // Clear selection when view mode changes (only for local state)
  React.useEffect(() => {
    if (!controlledSelectedIds) {
      setLocalSelectedIds(new Set());
    }
  }, [viewMode, controlledSelectedIds]);

  // Grid selection handler
  const handleSelectItem = React.useCallback((id: string, checked: boolean) => {
    const next = new Set(selectedIds);
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    setSelectedIds(next);
  }, [selectedIds, setSelectedIds]);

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
      {viewMode === "list" ? (
        <VoiceNotesDataTable
          voiceNotes={voiceNotes}
          playingId={playingId}
          onPlay={onPlay}
          onRename={onRename}
          onDelete={onDelete}
          selectedIds={Array.from(selectedIds)}
          onSelectionChange={(ids) => setSelectedIds(new Set(ids))}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {voiceNotes.map((note) => (
            <VoiceNoteCard
              key={note.id}
              voiceNote={note}
              isSelected={selectedIds.has(note.id)}
              onSelect={(checked) => handleSelectItem(note.id, checked)}
              isPlaying={playingId === note.id}
              onPlay={onPlay}
              onRename={onRename}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
