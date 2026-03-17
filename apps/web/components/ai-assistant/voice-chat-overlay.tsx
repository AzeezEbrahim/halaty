"use client";

import { useState, useCallback, type FC } from "react";
import {
  IconMicrophone,
  IconMicrophoneOff,
  IconX,
  IconActivity,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { useLocale } from "@/components/providers/locale-provider";
import { useChatContext } from "./chat-provider";
import { useVoiceChat, type VoiceChatStatus } from "@/lib/ai/use-voice-chat";

// ── Voice Chat Overlay ──────────────────────────────────────────────────

export const VoiceChatOverlay: FC = () => {
  const { t } = useLocale();
  const { activeProfile } = useChatContext();
  const [isOpen, setIsOpen] = useState(false);
  const [transcript, setTranscript] = useState<
    Array<{ text: string; role: "user" | "assistant" }>
  >([]);
  const [error, setError] = useState<string | null>(null);

  const handleTranscript = useCallback(
    (text: string, role: "user" | "assistant") => {
      setTranscript((prev) => {
        // Append to last entry if same role, otherwise new entry
        const last = prev[prev.length - 1];
        if (last && last.role === role) {
          return [...prev.slice(0, -1), { ...last, text: last.text + text }];
        }
        return [...prev, { text, role }];
      });
    },
    []
  );

  const handleError = useCallback((err: string) => {
    setError(err);
  }, []);

  const { status, start, stop, isActive, isConnecting } = useVoiceChat({
    profileId: activeProfile.id,
    profileFirstName: activeProfile.firstName,
    onTranscript: handleTranscript,
    onError: handleError,
  });

  const handleOpen = useCallback(async () => {
    setIsOpen(true);
    setTranscript([]);
    setError(null);
    await start();
  }, [start]);

  const handleClose = useCallback(() => {
    stop();
    setIsOpen(false);
    setTranscript([]);
    setError(null);
  }, [stop]);

  // ── Trigger Button (in composer area) ────────────────────────────

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={handleOpen}
        className="flex items-center justify-center h-8 w-8 rounded-full bg-foreground text-background hover:opacity-80 transition-opacity me-1"
        title={t("aiAssistant.voice.startVoiceChat")}
      >
        <IconActivity className="h-4 w-4" />
      </button>
    );
  }

  // ── Full-Screen Overlay ──────────────────────────────────────────

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background/95 backdrop-blur-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b p-4">
        <div className="flex items-center gap-2">
          <StatusIndicator status={status} />
          <span className="text-sm font-medium">
            {status === "connecting"
              ? t("aiAssistant.voice.connecting")
              : status === "active"
                ? t("aiAssistant.voice.listening")
                : status === "error"
                  ? t("aiAssistant.voice.error")
                  : t("aiAssistant.voice.title")}
          </span>
        </div>
        <Button variant="ghost" size="icon" onClick={handleClose}>
          <IconX className="h-5 w-5" />
        </Button>
      </div>

      {/* Transcript Area */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="mx-auto max-w-xl space-y-3">
          {transcript.map((entry, i) => (
            <div
              key={i}
              className={`rounded-lg px-4 py-2 text-sm ${
                entry.role === "user"
                  ? "ms-auto max-w-[80%] bg-foreground text-background"
                  : "me-auto max-w-[80%] bg-muted"
              }`}
            >
              {entry.text}
            </div>
          ))}
          {error && (
            <div className="rounded-lg bg-destructive/10 px-4 py-2 text-sm text-destructive">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Mic Control */}
      <div className="flex justify-center border-t p-6">
        {isActive ? (
          <button
            onClick={stop}
            className="flex h-20 w-20 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-lg transition-transform hover:scale-105 active:scale-95"
          >
            <IconMicrophoneOff className="h-8 w-8" />
          </button>
        ) : isConnecting ? (
          <button
            disabled
            className="flex h-20 w-20 items-center justify-center rounded-full bg-muted text-muted-foreground shadow-lg"
          >
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-current border-t-transparent" />
          </button>
        ) : (
          <button
            onClick={start}
            className="flex h-20 w-20 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 active:scale-95"
          >
            <IconMicrophone className="h-8 w-8" />
          </button>
        )}
      </div>
    </div>
  );
};

// ── Status Indicator ────────────────────────────────────────────────

function StatusIndicator({ status }: { status: VoiceChatStatus }) {
  const color =
    status === "active"
      ? "bg-green-500"
      : status === "connecting"
        ? "bg-yellow-500 animate-pulse"
        : status === "error"
          ? "bg-destructive"
          : "bg-muted-foreground";

  return <div className={`h-2.5 w-2.5 rounded-full ${color}`} />;
}
