"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  IconPlus,
  IconMicrophone,
  IconPlayerPlay,
  IconPlayerPause,
  IconX,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Slider } from "@workspace/ui/components/slider";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@workspace/ui/components/dialog";
import { ListToolbar } from "@/components/list-toolbar";
import { VoiceNotesList } from "@/components/voice-notes/voice-notes-list";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { VoiceRecorder } from "@/components/shared/voice-recorder";
import { createVoiceNote, updateVoiceNoteTitle, deleteVoiceNote } from "@/lib/actions/voice-notes";
import type { VoiceNote } from "@/lib/queries/voice-notes";
import type { ViewMode } from "@/components/view-toggle";
import { STORAGE_KEYS } from "@/lib/constants/storage-keys";
import { useLocale } from "@/components/providers/locale-provider";
import { createBrowserClient } from "@workspace/supabase/client";

const VIEW_MODE_KEY = STORAGE_KEYS.VOICE_NOTES_VIEW_MODE;

function loadViewMode(): ViewMode {
  if (typeof window === "undefined") return "list";
  try {
    const stored = localStorage.getItem(VIEW_MODE_KEY);
    if (stored === "list" || stored === "grid") {
      return stored;
    }
  } catch {
    // Ignore errors
  }
  return "list";
}

function saveViewMode(mode: ViewMode) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

interface VoiceNotesPageClientProps {
  voiceNotes: VoiceNote[];
  profileId: string;
}

export function VoiceNotesPageClient({
  voiceNotes,
  profileId,
}: VoiceNotesPageClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useLocale();

  // View mode state
  const [viewMode, setViewMode] = React.useState<ViewMode | null>(null);

  // Selection state
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  // Filter state from URL
  const search = searchParams.get("search") ?? "";
  const hasActiveFilters = Boolean(search);

  // Record dialog state
  const [recordDialogOpen, setRecordDialogOpen] = React.useState(false);
  const [recordTitle, setRecordTitle] = React.useState("");
  const [recordBlob, setRecordBlob] = React.useState<Blob | null>(null);
  const [recordMimeType, setRecordMimeType] = React.useState("");
  const [recordDuration, setRecordDuration] = React.useState(0);
  const [isSaving, setIsSaving] = React.useState(false);

  // Rename dialog state
  const [renameDialog, setRenameDialog] = React.useState<{ open: boolean; id: string | null; title: string }>({
    open: false,
    id: null,
    title: "",
  });

  // Delete confirmation state
  const [deleteConfirm, setDeleteConfirm] = React.useState<{
    open: boolean;
    ids: string[];
  }>({ open: false, ids: [] });
  const [isDeleting, setIsDeleting] = React.useState(false);

  // Audio playback state
  const [playingId, setPlayingId] = React.useState<string | null>(null);
  const [audioUrls, setAudioUrls] = React.useState<Record<string, string>>({});
  const [audioCurrentTime, setAudioCurrentTime] = React.useState(0);
  const [audioDuration, setAudioDuration] = React.useState(0);
  const [isSeeking, setIsSeeking] = React.useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  // Load view mode from localStorage on mount
  React.useEffect(() => {
    setViewMode(loadViewMode());
  }, []);

  // Filter voice notes by search
  const filteredVoiceNotes = React.useMemo(() => {
    if (!search) return voiceNotes;
    const q = search.toLowerCase();
    return voiceNotes.filter((note) =>
      note.title.toLowerCase().includes(q)
    );
  }, [voiceNotes, search]);

  // Get the playing note's title for the mini-player
  const playingNote = React.useMemo(() => {
    if (!playingId) return null;
    return voiceNotes.find((n) => n.id === playingId) ?? null;
  }, [playingId, voiceNotes]);

  // Update URL with filters
  const updateFilters = React.useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(updates).forEach(([key, value]) => {
        if (value) {
          params.set(key, value);
        } else {
          params.delete(key);
        }
      });
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );

  const handleSearchChange = React.useCallback(
    (value: string) => {
      updateFilters({ search: value || null });
    },
    [updateFilters]
  );

  const handleClearFilters = React.useCallback(() => {
    router.push(pathname);
  }, [router, pathname]);

  const handleViewModeChange = React.useCallback((mode: ViewMode) => {
    setViewMode(mode);
    saveViewMode(mode);
  }, []);

  const handleClearSelection = React.useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const handleToolbarBulkDelete = React.useCallback(() => {
    if (selectedIds.size > 0) {
      setDeleteConfirm({ open: true, ids: Array.from(selectedIds) });
    }
  }, [selectedIds]);

  // ── Audio playback ──

  const stopAudio = React.useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.ontimeupdate = null;
      audioRef.current.onended = null;
      audioRef.current.onloadedmetadata = null;
      audioRef.current = null;
    }
    setPlayingId(null);
    setAudioCurrentTime(0);
    setAudioDuration(0);
  }, []);

  const handlePlay = React.useCallback(async (noteId: string, filePath: string) => {
    // Toggle pause/resume if same note
    if (playingId === noteId) {
      if (audioRef.current) {
        if (audioRef.current.paused) {
          audioRef.current.play();
        } else {
          audioRef.current.pause();
        }
      }
      return;
    }

    let url = audioUrls[noteId];
    if (!url) {
      const supabase = createBrowserClient();
      const { data } = await supabase.storage
        .from("voice-notes")
        .createSignedUrl(filePath, 3600);
      if (data?.signedUrl) {
        url = data.signedUrl;
        setAudioUrls((prev) => ({ ...prev, [noteId]: data.signedUrl }));
      } else {
        return;
      }
    }

    // Stop current audio
    stopAudio();

    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onloadedmetadata = () => setAudioDuration(audio.duration);
    audio.ontimeupdate = () => {
      if (!isSeeking) {
        setAudioCurrentTime(audio.currentTime);
      }
    };
    audio.onended = () => stopAudio();
    audio.play();
    setPlayingId(noteId);
  }, [playingId, audioUrls, stopAudio, isSeeking]);

  const handleSeek = React.useCallback((values: number[]) => {
    const value = values[0];
    if (audioRef.current && value !== undefined) {
      audioRef.current.currentTime = value;
      setAudioCurrentTime(value);
    }
    setIsSeeking(false);
  }, []);

  // ── CRUD handlers ──

  const handleRename = React.useCallback((note: VoiceNote) => {
    setRenameDialog({ open: true, id: note.id, title: note.title });
  }, []);

  const handleDeleteSingle = React.useCallback((id: string) => {
    setDeleteConfirm({ open: true, ids: [id] });
  }, []);

  const handleAddNew = React.useCallback(() => {
    setRecordDialogOpen(true);
  }, []);

  const handleRecordingComplete = (blob: Blob, mimeType: string, durationSeconds: number) => {
    setRecordBlob(blob);
    setRecordMimeType(mimeType);
    setRecordDuration(durationSeconds);
  };

  const handleRecordingRemoved = () => {
    setRecordBlob(null);
    setRecordMimeType("");
    setRecordDuration(0);
  };

  const handleSaveRecording = async () => {
    if (!recordBlob || !recordTitle.trim()) return;

    setIsSaving(true);
    try {
      const ext = recordMimeType.split("/")[1]?.split(";")[0] ?? "webm";
      const file = new File([recordBlob], `recording.${ext}`, { type: recordMimeType });

      const formData = new FormData();
      formData.set("profileId", profileId);
      formData.set("title", recordTitle.trim());
      formData.set("durationSeconds", String(recordDuration));
      formData.set("file", file);

      const result = await createVoiceNote(formData);
      if (result.success) {
        toast.success(t("voiceNotes.createSuccess"));
        setRecordDialogOpen(false);
        setRecordTitle("");
        setRecordBlob(null);
        router.refresh();
      } else {
        toast.error(result.error?._form?.[0] ?? t("voiceNotes.createFailed"));
      }
    } catch {
      toast.error(t("voiceNotes.createFailed"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRenameConfirm = async () => {
    if (!renameDialog.id || !renameDialog.title.trim()) return;

    try {
      const result = await updateVoiceNoteTitle(renameDialog.id, renameDialog.title.trim());
      if (result.success) {
        toast.success(t("voiceNotes.renameSuccess"));
        router.refresh();
      } else {
        toast.error(result.error?._form?.[0] ?? t("voiceNotes.renameFailed"));
      }
    } catch {
      toast.error(t("voiceNotes.renameFailed"));
    } finally {
      setRenameDialog({ open: false, id: null, title: "" });
    }
  };

  const performDelete = async () => {
    setIsDeleting(true);
    try {
      let successCount = 0;
      for (const id of deleteConfirm.ids) {
        const result = await deleteVoiceNote(id);
        if (result.success) successCount++;
      }

      if (successCount > 0) {
        toast.success(
          deleteConfirm.ids.length === 1
            ? t("voiceNotes.deleteSuccess")
            : t("voiceNotes.bulkDeleteSuccess").replace("{count}", String(successCount))
        );
        setSelectedIds(new Set());
        router.refresh();
      }
      if (successCount < deleteConfirm.ids.length) {
        toast.error(t("voiceNotes.deleteFailed"));
      }
    } catch {
      toast.error(t("voiceNotes.deleteFailed"));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("voiceNotes.title")}</h1>
          <p className="text-muted-foreground">{t("voiceNotes.subtitle")}</p>
        </div>
        <Button onClick={handleAddNew} className="gap-2">
          <IconPlus className="h-4 w-4" />
          {t("voiceNotes.newRecording")}
        </Button>
      </div>

      {/* Toolbar with search and view toggle */}
      <ListToolbar
        searchPlaceholder={t("voiceNotes.searchPlaceholder") || "Search voice notes..."}
        searchValue={search}
        onSearchChange={handleSearchChange}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
        viewMode={viewMode ?? "list"}
        onViewModeChange={handleViewModeChange}
        selectedCount={selectedIds.size}
        onClearSelection={handleClearSelection}
        onBulkDelete={handleToolbarBulkDelete}
      />

      {/* Audio Mini-Player */}
      {playingNote && (
        <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-4 py-3">
          {/* Play/Pause */}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-primary"
            onClick={() => {
              if (audioRef.current) {
                if (audioRef.current.paused) {
                  audioRef.current.play();
                  // Force re-render to update icon
                  setAudioCurrentTime(audioRef.current.currentTime);
                } else {
                  audioRef.current.pause();
                  setAudioCurrentTime(audioRef.current.currentTime);
                }
              }
            }}
          >
            {audioRef.current?.paused ? (
              <IconPlayerPlay className="h-4 w-4" />
            ) : (
              <IconPlayerPause className="h-4 w-4" />
            )}
          </Button>

          {/* Note title */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <IconMicrophone className="h-4 w-4 text-muted-foreground shrink-0" />
            <span className="text-sm font-medium truncate max-w-[150px]">
              {playingNote.title}
            </span>
          </div>

          {/* Time elapsed */}
          <span className="text-xs font-mono text-muted-foreground shrink-0 w-10 text-end">
            {formatTime(audioCurrentTime)}
          </span>

          {/* Progress bar */}
          <Slider
            value={[audioCurrentTime]}
            min={0}
            max={audioDuration || 1}
            step={0.1}
            onValueChange={(values) => {
              setIsSeeking(true);
              setAudioCurrentTime(values[0] ?? 0);
            }}
            onValueCommit={handleSeek}
            className="flex-1"
          />

          {/* Time remaining */}
          <span className="text-xs font-mono text-muted-foreground shrink-0 w-10">
            -{formatTime(Math.max(0, audioDuration - audioCurrentTime))}
          </span>

          {/* Stop */}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
            onClick={stopAudio}
          >
            <IconX className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Voice Notes List */}
      <VoiceNotesList
        voiceNotes={filteredVoiceNotes}
        viewMode={viewMode ?? "list"}
        playingId={playingId}
        onPlay={handlePlay}
        onRename={handleRename}
        onDelete={handleDeleteSingle}
        onAddNew={handleAddNew}
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
      />

      {/* Record/Upload Dialog */}
      <Dialog
        open={recordDialogOpen}
        onOpenChange={(open) => {
          setRecordDialogOpen(open);
          if (!open) {
            setRecordTitle("");
            setRecordBlob(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("voiceNotes.newRecording")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="voice-note-title">
                {t("voiceNotes.saveTitle")} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="voice-note-title"
                placeholder={t("voiceNotes.untitled")}
                value={recordTitle}
                onChange={(e) => setRecordTitle(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("voiceNotes.recording")}</Label>
              <VoiceRecorder
                onRecordingComplete={handleRecordingComplete}
                onRecordingRemoved={handleRecordingRemoved}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecordDialogOpen(false)}>
              {t("common.cancel") || "Cancel"}
            </Button>
            <Button
              onClick={handleSaveRecording}
              disabled={isSaving || !recordBlob || !recordTitle.trim()}
            >
              {isSaving ? (t("common.saving") || "Saving...") : (t("common.save") || "Save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename Dialog */}
      <Dialog
        open={renameDialog.open}
        onOpenChange={(open) => {
          if (!open) setRenameDialog({ open: false, id: null, title: "" });
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("voiceNotes.rename")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-4">
            <Label htmlFor="rename-title">{t("dataTable.columns.title")}</Label>
            <Input
              id="rename-title"
              value={renameDialog.title}
              onChange={(e) => setRenameDialog((prev) => ({ ...prev, title: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleRenameConfirm();
              }}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameDialog({ open: false, id: null, title: "" })}>
              {t("common.cancel") || "Cancel"}
            </Button>
            <Button onClick={handleRenameConfirm} disabled={!renameDialog.title.trim()}>
              {t("common.save") || "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={deleteConfirm.open}
        onOpenChange={(open) => setDeleteConfirm((prev) => ({ ...prev, open }))}
        title={t("voiceNotes.deleteTitle")}
        description={
          deleteConfirm.ids.length === 1
            ? t("voiceNotes.confirmDelete")
            : t("voiceNotes.bulkDeleteConfirm").replace("{count}", String(deleteConfirm.ids.length))
        }
        confirmLabel={t("common.delete") || "Delete"}
        variant="destructive"
        onConfirm={performDelete}
        isLoading={isDeleting}
      />
    </div>
  );
}
