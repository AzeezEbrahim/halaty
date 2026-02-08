"use client";

import * as React from "react";
import {
  IconMicrophone,
  IconPlayerStop,
  IconUpload,
  IconTrash,
  IconRefresh,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { useLocale } from "@/components/providers/locale-provider";

interface VoiceRecorderProps {
  onRecordingComplete: (blob: Blob, mimeType: string, durationSeconds: number) => void;
  onRecordingRemoved: () => void;
  existingAudioUrl?: string | null;
  maxDurationSeconds?: number;
  disabled?: boolean;
}

type RecorderState = "idle" | "recording" | "preview";

function getSupportedMimeType(): string {
  const types = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const type of types) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return "audio/webm";
}

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function VoiceRecorder({
  onRecordingComplete,
  onRecordingRemoved,
  existingAudioUrl,
  maxDurationSeconds = 300,
  disabled = false,
}: VoiceRecorderProps) {
  const { t } = useLocale();
  const [state, setState] = React.useState<RecorderState>(
    existingAudioUrl ? "preview" : "idle"
  );
  const [elapsed, setElapsed] = React.useState(0);
  const [audioUrl, setAudioUrl] = React.useState<string | null>(existingAudioUrl ?? null);
  const [error, setError] = React.useState<string | null>(null);
  const [supportsRecording, setSupportsRecording] = React.useState(true);

  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = React.useRef<number>(0);
  const streamRef = React.useRef<MediaStream | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setSupportsRecording(
      typeof navigator !== "undefined" &&
      !!navigator.mediaDevices?.getUserMedia &&
      typeof MediaRecorder !== "undefined"
    );
  }, []);

  // Cleanup on unmount
  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioUrl && audioUrl !== existingAudioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = getSupportedMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);

        // Clean up old preview URL
        if (audioUrl && audioUrl !== existingAudioUrl) {
          URL.revokeObjectURL(audioUrl);
        }

        setAudioUrl(url);
        setState("preview");

        const durationSeconds = Math.round((Date.now() - startTimeRef.current) / 1000);
        onRecordingComplete(blob, mimeType.split(";")[0] ?? mimeType, durationSeconds);

        // Stop tracks
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      };

      recorder.start(1000); // Collect in 1-second chunks
      startTimeRef.current = Date.now();
      setElapsed(0);
      setState("recording");

      // Timer
      timerRef.current = setInterval(() => {
        const secs = Math.round((Date.now() - startTimeRef.current) / 1000);
        setElapsed(secs);

        // Auto-stop at max duration
        if (secs >= maxDurationSeconds) {
          stopRecording();
        }
      }, 1000);
    } catch {
      setError(t("voiceNotes.permissionDenied"));
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const handleReRecord = () => {
    if (audioUrl && audioUrl !== existingAudioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    setAudioUrl(null);
    setElapsed(0);
    setState("idle");
    onRecordingRemoved();
  };

  const handleRemove = () => {
    if (audioUrl && audioUrl !== existingAudioUrl) {
      URL.revokeObjectURL(audioUrl);
    }
    setAudioUrl(null);
    setElapsed(0);
    setState("idle");
    onRecordingRemoved();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate type
    const allowedTypes = [
      "audio/webm", "audio/mp4", "audio/mpeg", "audio/ogg",
      "audio/wav", "audio/x-m4a", "audio/aac", "audio/mp3",
    ];
    if (!allowedTypes.includes(file.type)) {
      setError(t("voiceNotes.invalidFormat"));
      return;
    }

    // Validate size (25MB)
    if (file.size > 25 * 1024 * 1024) {
      setError(t("voiceNotes.tooLarge"));
      return;
    }

    setError(null);

    // Clean up old preview URL
    if (audioUrl && audioUrl !== existingAudioUrl) {
      URL.revokeObjectURL(audioUrl);
    }

    const url = URL.createObjectURL(file);
    setAudioUrl(url);
    setState("preview");

    // Get duration from audio element
    const audio = new Audio(url);
    audio.addEventListener("loadedmetadata", () => {
      const durationSeconds = Math.round(audio.duration);
      onRecordingComplete(file, file.type, durationSeconds);
    });
    audio.addEventListener("error", () => {
      onRecordingComplete(file, file.type, 0);
    });

    // Reset file input
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="space-y-3">
      {error && (
        <p className="text-sm text-destructive">{error}</p>
      )}

      {state === "idle" && (
        <div className="flex items-center gap-2">
          {supportsRecording && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={startRecording}
              disabled={disabled}
              className="gap-2"
            >
              <IconMicrophone className="h-4 w-4" />
              {t("voiceNotes.record")}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled}
            className="gap-2"
          >
            <IconUpload className="h-4 w-4" />
            {t("voiceNotes.upload")}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={handleFileUpload}
          />
          {!supportsRecording && (
            <p className="text-xs text-muted-foreground">{t("voiceNotes.unsupported")}</p>
          )}
        </div>
      )}

      {state === "recording" && (
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={stopRecording}
            className="gap-2"
          >
            <IconPlayerStop className="h-4 w-4" />
            {t("voiceNotes.stop")}
          </Button>
          <div className="flex items-center gap-2 text-sm">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
            </span>
            <span className="font-mono tabular-nums">
              {formatElapsed(elapsed)}
            </span>
            <span className="text-muted-foreground">
              / {formatElapsed(maxDurationSeconds)}
            </span>
          </div>
        </div>
      )}

      {state === "preview" && audioUrl && (
        <div className="flex items-center gap-3 flex-wrap">
          <audio controls src={audioUrl} className="h-8 max-w-[260px]" />
          <div className="flex items-center gap-1">
            {supportsRecording && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleReRecord}
                disabled={disabled}
                className="gap-1.5 text-xs"
              >
                <IconRefresh className="h-3.5 w-3.5" />
                {t("voiceNotes.reRecord")}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleRemove}
              disabled={disabled}
              className="gap-1.5 text-xs text-destructive hover:text-destructive"
            >
              <IconTrash className="h-3.5 w-3.5" />
              {t("voiceNotes.remove")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
