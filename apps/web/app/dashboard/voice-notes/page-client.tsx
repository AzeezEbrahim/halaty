"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  IconPlus,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@workspace/ui/components/dialog";
import {
  AudioPlayerProvider,
  useAudioPlayer,
} from "@/components/shared/audio-player";
import { ListToolbar } from "@/components/list-toolbar";
import { VoiceNotesList } from "@/components/voice-notes/voice-notes-list";
import { AudioMiniPlayer } from "@/components/shared/audio-mini-player";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { VoiceRecorder, type VoiceRecorderHandle } from "@/components/shared/voice-recorder";
import { createVoiceNote, updateVoiceNoteTitle, deleteVoiceNote } from "@/lib/actions/voice-notes";
import { trackEvent } from "@/lib/analytics";
import type { VoiceNote } from "@/lib/queries/voice-notes";
import { useLocale } from "@/components/providers/locale-provider";
import { createBrowserClient } from "@workspace/supabase/client";

interface VoiceNotesPageClientProps {
  voiceNotes: VoiceNote[];
  profileId: string;
  maxDurationSeconds?: number;
}

export function VoiceNotesPageClient({
  voiceNotes,
  profileId,
  maxDurationSeconds,
}: VoiceNotesPageClientProps) {
  return (
    <AudioPlayerProvider>
      <VoiceNotesPageInner voiceNotes={voiceNotes} profileId={profileId} maxDurationSeconds={maxDurationSeconds} />
    </AudioPlayerProvider>
  );
}

function VoiceNotesPageInner({
  voiceNotes,
  profileId,
  maxDurationSeconds,
}: VoiceNotesPageClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useLocale();
  const player = useAudioPlayer();

  // Selection state
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  // Filter state from URL
  const search = searchParams.get("search") ?? "";
  const hasActiveFilters = Boolean(search);

  // Record dialog state
  const voiceRecorderRef = React.useRef<VoiceRecorderHandle>(null);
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

  // Audio URL cache
  const [audioUrls, setAudioUrls] = React.useState<Record<string, string>>({});

  // Pending drop file (from main page drag-and-drop)
  const [pendingDropFile, setPendingDropFile] = React.useState<File | null>(null);

  // Filter voice notes by search
  const filteredVoiceNotes = React.useMemo(() => {
    if (!search) return voiceNotes;
    const q = search.toLowerCase();
    return voiceNotes.filter((note) =>
      note.title.toLowerCase().includes(q)
    );
  }, [voiceNotes, search]);

  // Get the playing note's title for the mini-player using AudioPlayer context
  const playingNote = React.useMemo(() => {
    if (!player.activeItem) return null;
    return voiceNotes.find((n) => n.id === player.activeItem?.id) ?? null;
  }, [player.activeItem, voiceNotes]);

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

  const handleClearSelection = React.useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const handleToolbarBulkDelete = React.useCallback(() => {
    if (selectedIds.size > 0) {
      setDeleteConfirm({ open: true, ids: Array.from(selectedIds) });
    }
  }, [selectedIds]);

  // ── Audio playback via AudioPlayerProvider ──

  const stopAudio = React.useCallback(() => {
    player.pause();
    player.setActiveItem(null);
  }, [player]);

  const handlePlay = React.useCallback(async (noteId: string, filePath: string) => {
    // Toggle pause/resume if same note
    if (player.activeItem?.id === noteId) {
      if (player.isPlaying) {
        player.pause();
      } else {
        player.play();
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

    player.play({ id: noteId, src: url });
  }, [player, audioUrls]);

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

  // ── Page-level drag-and-drop ──

  const [isPageDragOver, setIsPageDragOver] = React.useState(false);
  const dragCounterRef = React.useRef(0);

  const handlePageDragEnter = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (dragCounterRef.current === 1) {
      setIsPageDragOver(true);
    }
  }, []);

  const handlePageDragOver = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handlePageDragLeave = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsPageDragOver(false);
    }
  }, []);

  const handlePageDrop = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsPageDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      setPendingDropFile(file);
      setRecordDialogOpen(true);
    }
  }, []);

  // Feed pending drop file to VoiceRecorder when dialog opens
  // Uses requestAnimationFrame retry because the VoiceRecorder ref
  // may not be set until the dialog's DOM has fully committed.
  React.useEffect(() => {
    if (!recordDialogOpen || !pendingDropFile) return;

    let cancelled = false;
    const tryLoad = () => {
      if (cancelled) return;
      if (voiceRecorderRef.current) {
        voiceRecorderRef.current.loadFile(pendingDropFile);
        setPendingDropFile(null);
      } else {
        requestAnimationFrame(tryLoad);
      }
    };
    requestAnimationFrame(tryLoad);

    return () => { cancelled = true; };
  }, [recordDialogOpen, pendingDropFile]);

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
      // Map MIME types to proper file extensions
      const mimeToExt: Record<string, string> = {
        "audio/mpeg": "mp3",
        "audio/x-m4a": "m4a",
        "audio/mp4": "m4a",
        "audio/aac": "aac",
      };
      const rawExt = recordMimeType.split("/")[1]?.split(";")[0] ?? "webm";
      const ext = mimeToExt[recordMimeType] ?? rawExt;
      const file = new File([recordBlob], `recording.${ext}`, { type: recordMimeType });

      const formData = new FormData();
      formData.set("profileId", profileId);
      formData.set("title", recordTitle.trim());
      formData.set("durationSeconds", String(recordDuration));
      formData.set("file", file);

      const result = await createVoiceNote(formData);
      if (result.success) {
        toast.success(t("voiceNotes.createSuccess"));
        trackEvent("voice_note_created", { duration_seconds: recordDuration });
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
        trackEvent("voice_note_deleted", { count: successCount });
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
    <div
      className={`flex min-h-[calc(100svh-3.5rem)] flex-col gap-4 p-4 lg:gap-6 lg:p-6 transition-colors ${isPageDragOver ? "bg-primary/5 ring-2 ring-inset ring-primary/20 rounded-lg" : ""}`}
      onDragEnter={handlePageDragEnter}
      onDragOver={handlePageDragOver}
      onDragLeave={handlePageDragLeave}
      onDrop={handlePageDrop}
    >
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

      {/* Toolbar with search */}
      <ListToolbar
        searchPlaceholder={t("voiceNotes.searchPlaceholder") || "Search voice notes..."}
        searchValue={search}
        onSearchChange={handleSearchChange}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
        viewMode="list"
        onViewModeChange={() => {}}
        hideViewToggle
        selectedCount={selectedIds.size}
        onClearSelection={handleClearSelection}
        onBulkDelete={handleToolbarBulkDelete}
      />

      {/* Voice Notes List */}
      <VoiceNotesList
        voiceNotes={filteredVoiceNotes}
        playingId={player.activeItem && player.isPlaying ? String(player.activeItem.id) : null}
        onPlay={handlePlay}
        onRename={handleRename}
        onDelete={handleDeleteSingle}
        onAddNew={handleAddNew}
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
      />

      {/* Record/Upload Dialog */}
      {recordDialogOpen && (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) {
            setRecordTitle("");
            setRecordBlob(null);
            setRecordDialogOpen(false);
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
                ref={voiceRecorderRef}
                onRecordingComplete={handleRecordingComplete}
                onRecordingRemoved={handleRecordingRemoved}
                maxDurationSeconds={maxDurationSeconds}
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
      )}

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

      {/* Floating mini-player */}
      {playingNote && (
        <AudioMiniPlayer
          title={playingNote.title}
          onClose={stopAudio}
        />
      )}
    </div>
  );
}
