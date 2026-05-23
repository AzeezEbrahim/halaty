"use client";
import * as React from "react";
import { toast } from "sonner";
import { IconSearch, IconMicrophone, IconPlayerPlay, IconPlayerPause, IconPlus } from "@tabler/icons-react";
import { Input } from "@workspace/ui/components/input";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@workspace/ui/components/dialog";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { SelectableRecordCard } from "./selectable-record-card";
import { VoiceRecorder } from "@/components/shared/voice-recorder";
import { AudioMiniPlayer } from "@/components/shared/audio-mini-player";
import {
  AudioPlayerProvider,
  useAudioPlayer,
} from "@/components/shared/audio-player";
import { useLocale } from "@/components/providers/locale-provider";
import { createBrowserClient } from "@workspace/supabase/client";

interface VoiceNoteItem {
  id: string;
  title: string;
  duration_seconds: number | null;
  file_path: string;
  created_at: string;
}

interface WizardStepVoiceNotesProps {
  voiceNotes: VoiceNoteItem[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onVoiceNoteCreated: (id: string) => void;
  profileId: string;
  maxDurationSeconds?: number;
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

export function WizardStepVoiceNotes(props: WizardStepVoiceNotesProps) {
  return (
    <AudioPlayerProvider>
      <WizardStepVoiceNotesInner {...props} />
    </AudioPlayerProvider>
  );
}

function WizardStepVoiceNotesInner({
  voiceNotes,
  selectedId,
  onSelect,
  onVoiceNoteCreated,
  profileId,
  maxDurationSeconds,
}: WizardStepVoiceNotesProps) {
  const { t, locale } = useLocale();
  const player = useAudioPlayer();
  const [search, setSearch] = React.useState("");
  const [recordDialogOpen, setRecordDialogOpen] = React.useState(false);
  const [recordTitle, setRecordTitle] = React.useState("");
  const [recordBlob, setRecordBlob] = React.useState<Blob | null>(null);
  const [recordMimeType, setRecordMimeType] = React.useState("");
  const [recordDuration, setRecordDuration] = React.useState(0);
  const [isSaving, setIsSaving] = React.useState(false);

  // Audio URL cache
  const [audioUrls, setAudioUrls] = React.useState<Record<string, string>>({});

  const filtered = React.useMemo(() => {
    if (!search.trim()) return voiceNotes;
    const q = search.toLowerCase();
    return voiceNotes.filter((n) => n.title.toLowerCase().includes(q));
  }, [voiceNotes, search]);

  // Get the playing note for the mini-player
  const playingNote = React.useMemo(() => {
    if (!player.activeItem) return null;
    return voiceNotes.find((n) => n.id === player.activeItem?.id) ?? null;
  }, [player.activeItem, voiceNotes]);

  const handlePlay = React.useCallback(
    async (noteId: string, filePath: string) => {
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
      if (!url && filePath) {
        const supabase = createBrowserClient();
        const { data } = await supabase.storage
          .from("voice-notes")
          .createSignedUrl(filePath, 3600);
        if (data?.signedUrl) {
          url = data.signedUrl;
          setAudioUrls((prev) => ({ ...prev, [noteId]: data.signedUrl }));
        }
      }

      if (!url) return;
      player.play({ id: noteId, src: url });
    },
    [player, audioUrls]
  );

  const stopAudio = React.useCallback(() => {
    player.pause();
    player.setActiveItem(null);
  }, [player]);

  const handleToggle = (id: string) => {
    onSelect(selectedId === id ? null : id);
  };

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
      const { createVoiceNote } = await import("@/lib/actions/voice-notes");

      const ext = recordMimeType.split("/")[1]?.split(";")[0] ?? "webm";
      const file = new File([recordBlob], `recording.${ext}`, { type: recordMimeType });

      const formData = new FormData();
      formData.set("profileId", profileId);
      formData.set("title", recordTitle.trim());
      formData.set("durationSeconds", String(recordDuration));
      formData.set("file", file);

      const result = await createVoiceNote(formData);
      if (result.success && result.data) {
        onVoiceNoteCreated(result.data.voiceNoteId);
        setRecordDialogOpen(false);
        setRecordTitle("");
        setRecordBlob(null);
      } else if (!result.success) {
        const errorMsg = result.error?._form?.[0] ?? t("voiceNotes.createFailed");
        toast.error(errorMsg);
      }
    } catch {
      toast.error(t("voiceNotes.createFailed"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>{t("caseStudies.wizard.selectVoiceNote")}</CardTitle>
              <CardDescription>{t("caseStudies.wizard.selectVoiceNoteDesc")}</CardDescription>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {selectedId && (
                <Badge variant="secondary">
                  {t("caseStudies.wizard.selectedCount").replace("{count}", "1")}
                </Badge>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRecordDialogOpen(true)}
                className="gap-2"
              >
                <IconPlus className="h-4 w-4" />
                {t("caseStudies.wizard.recordNew")}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <IconSearch className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t("caseStudies.wizard.searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-9"
            />
          </div>
          <ScrollArea type="always" className="h-[250px] sm:h-[350px] -me-3">
            {filtered.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground pe-3">
                <p>{t("caseStudies.wizard.noVoiceNotes")}</p>
              </div>
            ) : (
              <div className="space-y-2 pe-3">
                {filtered.map((note) => {
                  const isPlaying =
                    player.activeItem?.id === note.id && player.isPlaying;
                  return (
                    <SelectableRecordCard
                      key={note.id}
                      isSelected={selectedId === note.id}
                      onToggle={() => handleToggle(note.id)}
                      icon={
                        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted">
                          <IconMicrophone className="h-4 w-4 text-muted-foreground" />
                        </div>
                      }
                      title={note.title}
                      subtitle={formatDate(note.created_at, locale)}
                      badge={formatDuration(note.duration_seconds)}
                      badgeVariant="secondary"
                      onPreview={() => handlePlay(note.id, note.file_path)}
                      previewIcon={
                        isPlaying ? (
                          <IconPlayerPause className="h-4 w-4 text-primary" />
                        ) : (
                          <IconPlayerPlay className="h-4 w-4 text-muted-foreground" />
                        )
                      }
                    />
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </CardContent>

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
                <Label htmlFor="wizard-voice-note-title">
                  {t("voiceNotes.saveTitle")} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="wizard-voice-note-title"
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
      </Card>

      {/* Floating mini-player */}
      {playingNote && (
        <AudioMiniPlayer
          title={playingNote.title}
          onClose={stopAudio}
        />
      )}
    </>
  );
}
