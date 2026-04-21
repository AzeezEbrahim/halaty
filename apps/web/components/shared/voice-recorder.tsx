"use client";

import * as React from "react";
import {
  IconCircleFilled,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPlayerStopFilled,
  IconTrash,
  IconUpload,
} from "@tabler/icons-react";

import { Button } from "@workspace/ui/components/button";
import { Separator } from "@workspace/ui/components/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { LiveWaveform } from "@workspace/ui/components/ui/live-waveform";
import { MicSelector } from "@workspace/ui/components/ui/mic-selector";
import { useLocale } from "@/components/providers/locale-provider";

const ACCEPTED_AUDIO_TYPES = [
  "audio/webm",
  "audio/mp4",
  "audio/x-m4a",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/aac",
];

const ACCEPTED_EXTENSIONS = ".webm,.m4a,.mp3,.ogg,.wav,.aac";

export interface VoiceRecorderHandle {
  cleanup: () => void;
  loadFile: (file: File) => void;
}

interface VoiceRecorderProps {
  onRecordingComplete: (blob: Blob, mimeType: string, durationSeconds: number) => void;
  onRecordingRemoved: () => void;
  existingAudioUrl?: string | null;
  maxDurationSeconds?: number;
  disabled?: boolean;
}

type RecordingState = "idle" | "loading" | "recording" | "recorded" | "playing";

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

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

export const VoiceRecorder = React.forwardRef<VoiceRecorderHandle, VoiceRecorderProps>(function VoiceRecorder({
  onRecordingComplete,
  onRecordingRemoved,
  existingAudioUrl,
  maxDurationSeconds = 300,
  disabled = false,
}, ref) {
  const { t } = useLocale();
  const [selectedDevice, setSelectedDevice] = React.useState<string>("");
  const [isMuted, setIsMuted] = React.useState(false);
  const [state, setState] = React.useState<RecordingState>(
    existingAudioUrl ? "recorded" : "idle"
  );
  const [audioBlob, setAudioBlob] = React.useState<Blob | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);

  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);
  const audioElementRef = React.useRef<HTMLAudioElement | null>(null);
  const startTimeRef = React.useRef<number>(0);
  const stopTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const timerIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  const killStream = React.useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const clearTimer = React.useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  const fullCleanup = React.useCallback(() => {
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    clearTimer();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    killStream();
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current = null;
    }
  }, [killStream, clearTimer]);

  const handleFileUploadRef = React.useRef<((file: File) => void) | null>(null);

  React.useImperativeHandle(ref, () => ({
    cleanup: fullCleanup,
    loadFile: (file: File) => handleFileUploadRef.current?.(file),
  }), [fullCleanup]);

  const stopRecording = React.useCallback(() => {
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    clearTimer();

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }, [clearTimer]);

  const startRecording = React.useCallback(async () => {
    setError(null);

    try {
      setState("loading");

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedDevice ? { deviceId: { exact: selectedDevice } } : true,
      });
      streamRef.current = stream;

      const mimeType = getSupportedMimeType();
      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const durationSeconds = Math.round((Date.now() - startTimeRef.current) / 1000);

        setAudioBlob(blob);
        setState("recorded");
        onRecordingComplete(blob, mimeType.split(";")[0] ?? mimeType, durationSeconds);

        if (stopTimeoutRef.current) {
          clearTimeout(stopTimeoutRef.current);
          stopTimeoutRef.current = null;
        }

        killStream();
      };

      mediaRecorder.start();
      startTimeRef.current = Date.now();
      setElapsedSeconds(0);
      setState("recording");

      timerIntervalRef.current = setInterval(() => {
        setElapsedSeconds(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 1000);

      stopTimeoutRef.current = setTimeout(() => {
        stopRecording();
      }, maxDurationSeconds * 1000);
    } catch {
      setError(t("voiceNotes.permissionDenied"));
      setState("idle");
    }
  }, [killStream, maxDurationSeconds, onRecordingComplete, selectedDevice, stopRecording, t]);

  const playRecording = React.useCallback(() => {
    if (!audioBlob) return;

    const objectUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(objectUrl);
    audioElementRef.current = audio;

    audio.onended = () => {
      URL.revokeObjectURL(objectUrl);
      setState("recorded");
    };

    audio.play();
    setState("playing");
  }, [audioBlob]);

  const pausePlayback = React.useCallback(() => {
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      setState("recorded");
    }
  }, []);

  const restart = React.useCallback(() => {
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current = null;
    }

    setAudioBlob(null);
    audioChunksRef.current = [];
    setState("idle");
    onRecordingRemoved();
  }, [onRecordingRemoved]);

  React.useEffect(() => {
    if (isMuted && state === "recording") {
      stopRecording();
    }
  }, [isMuted, state, stopRecording]);

  React.useEffect(() => {
    return () => {
      if (stopTimeoutRef.current) {
        clearTimeout(stopTimeoutRef.current);
      }
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }

      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }

      // Kill mic stream directly so it stops even if onstop doesn't fire
      killStream();

      if (audioElementRef.current) {
        audioElementRef.current.pause();
      }
    };
  }, [killStream]);

  const [isDragOver, setIsDragOver] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileUpload = React.useCallback(
    (file: File) => {
      if (!ACCEPTED_AUDIO_TYPES.includes(file.type) && !file.name.match(/\.(webm|m4a|mp3|ogg|wav|aac)$/i)) {
        setError(t("voiceNotes.invalidFormat"));
        return;
      }
      if (file.size > 25 * 1024 * 1024) {
        setError(t("voiceNotes.tooLarge"));
        return;
      }
      setError(null);

      const audio = new Audio();
      audio.src = URL.createObjectURL(file);
      audio.onloadedmetadata = () => {
        const duration = Math.round(audio.duration);
        URL.revokeObjectURL(audio.src);

        // Enforce same max duration as live recording
        if (duration > maxDurationSeconds) {
          setError(
            (t("voiceNotes.durationExceeded") || "Audio exceeds the maximum duration of {duration}")
              .replace("{duration}", formatTime(maxDurationSeconds))
          );
          return;
        }

        setAudioBlob(file);
        setState("recorded");
        onRecordingComplete(file, file.type, duration);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(audio.src);
        setError(t("voiceNotes.invalidFormat"));
      };
    },
    [onRecordingComplete, maxDurationSeconds, t]
  );

  // Keep ref in sync for imperative handle
  handleFileUploadRef.current = handleFileUpload;

  const handleDrop = React.useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFileUpload(file);
    },
    [handleFileUpload]
  );

  const handleDragOver = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleFileInputChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFileUpload(file);
      e.target.value = "";
    },
    [handleFileUpload]
  );

  const showWaveform = state === "recording" && !isMuted;
  const showProcessing = state === "loading" || state === "playing";
  const showRecorded = state === "recorded";

  return (
    <div className="w-full space-y-3">
      {error && <p className="text-sm text-destructive">{error}</p>}

      {/* Inline recorder row */}
      <div className="flex items-center gap-2 rounded-lg border bg-background p-2">
        {/* Record / Stop button */}
        {state === "idle" && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                onClick={startRecording}
                disabled={isMuted || disabled}
                aria-label={t("voiceNotes.record")}
              >
                <IconCircleFilled className="size-5 text-destructive" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("voiceNotes.record")}</TooltipContent>
          </Tooltip>
        )}

        {(state === "loading" || state === "recording") && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                onClick={stopRecording}
                disabled={state === "loading"}
                aria-label={t("voiceNotes.stop")}
              >
                <IconPlayerStopFilled className="size-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("voiceNotes.stop")}</TooltipContent>
          </Tooltip>
        )}

        {showRecorded && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                onClick={playRecording}
                aria-label={t("voiceNotes.play") || "Play"}
              >
                <IconPlayerPlayFilled className="size-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("voiceNotes.play") || "Play"}</TooltipContent>
          </Tooltip>
        )}

        {state === "playing" && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                onClick={pausePlayback}
                aria-label={t("voiceNotes.pause") || "Pause"}
              >
                <IconPlayerPauseFilled className="size-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t("voiceNotes.pause") || "Pause"}</TooltipContent>
          </Tooltip>
        )}

        {/* Waveform area */}
        <div className="h-8 min-w-0 flex-1">
          <div className="flex h-full items-center rounded-md bg-foreground/5 text-foreground/70">
            <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-sm">
              <LiveWaveform
                active={showWaveform}
                processing={showProcessing}
                deviceId={selectedDevice}
                barWidth={3}
                barGap={1}
                barRadius={4}
                fadeEdges={true}
                fadeWidth={24}
                sensitivity={1.8}
                smoothingTimeConstant={0.85}
                height={20}
                mode="scrolling"
                className={`h-full w-full transition-opacity duration-300 ${
                  state === "idle" ? "opacity-0" : ""
                }`}
              />

              {state === "idle" && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-xs font-medium text-foreground/50">
                    {t("voiceNotes.maxDuration")?.replace("{duration}", formatTime(maxDurationSeconds)) || `Max: ${formatTime(maxDurationSeconds)}`}
                  </span>
                </div>
              )}

              {state === "recording" && (
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-center">
                  <span className="text-[10px] font-mono font-medium tabular-nums text-destructive/80">
                    {formatTime(elapsedSeconds)} / {formatTime(maxDurationSeconds)}
                  </span>
                </div>
              )}

              {showRecorded && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-xs font-medium text-foreground/50">
                    {t("voiceNotes.readyToPlay") || "Ready to Play"}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        <Separator orientation="vertical" className="h-5" />

        {/* Delete button */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 text-destructive hover:text-destructive"
              onClick={restart}
              disabled={
                state === "idle" ||
                state === "loading" ||
                state === "recording" ||
                disabled
              }
              aria-label={t("voiceNotes.delete")}
            >
              <IconTrash className="size-5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t("voiceNotes.delete")}</TooltipContent>
        </Tooltip>
      </div>

      {/* Mic selector */}
      <MicSelector
        value={selectedDevice}
        onValueChange={setSelectedDevice}
        muted={isMuted}
        onMutedChange={setIsMuted}
        disabled={state === "recording" || state === "loading" || disabled}
        labels={{
          loading: t("voiceNotes.mic.loading"),
          noMicrophone: t("voiceNotes.mic.noMicrophone"),
          loadingDevices: t("voiceNotes.mic.loadingDevices"),
          mute: t("voiceNotes.mic.mute"),
          unmute: t("voiceNotes.mic.unmute"),
          error: t("voiceNotes.mic.error"),
        }}
      />

      <Separator />

      {/* Drag & drop upload area */}
      <div
        role="button"
        tabIndex={0}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click();
        }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 transition-colors ${
          isDragOver
            ? "border-primary bg-primary/5"
            : "border-muted-foreground/25 hover:border-muted-foreground/50"
        } ${disabled ? "pointer-events-none opacity-50" : ""}`}
      >
        <IconUpload className="size-6 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          {t("voiceNotes.dragDropUpload") || "Drag & drop an audio file, or click to browse"}
        </p>
        <p className="text-xs text-muted-foreground/70">
          WebM, M4A, MP3, OGG, WAV, AAC
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_EXTENSIONS}
          onChange={handleFileInputChange}
          className="hidden"
          disabled={disabled}
        />
      </div>
    </div>
  );
});
