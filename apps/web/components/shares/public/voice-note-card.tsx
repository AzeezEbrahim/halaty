"use client";

import * as React from "react";
import {
  IconMicrophone,
  IconPlayerPlayFilled,
  IconPlayerPauseFilled,
} from "@tabler/icons-react";
import {
  AudioPlayerProvider,
  useAudioPlayer,
  useAudioPlayerTime,
} from "@/components/shared/audio-player";
import { AudioScrubber, useWaveformData } from "@/components/shared/waveform";

const SPEED_OPTIONS = [0.5, 1, 1.5, 2] as const;

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

interface VoiceNoteCardInnerProps {
  src: string;
  title: string;
}

function VoiceNoteCardInner({ src, title }: VoiceNoteCardInnerProps) {
  const player = useAudioPlayer();
  const currentTime = useAudioPlayerTime();
  const [showSpeedPicker, setShowSpeedPicker] = React.useState(false);
  const waveformData = useWaveformData(src);

  const isActive = player.isItemActive("voice-note");
  const isPlaying = isActive && player.isPlaying;
  const duration = player.duration;
  // MEDIA_ERR_SRC_NOT_SUPPORTED (4): the browser can't decode the audio
  // format. Voice notes are recorded as webm/opus, which Safari/iOS can't
  // play — surface a clear message instead of failing silently.
  const isUnsupported = isActive && player.error?.code === 4;

  const togglePlay = async () => {
    if (isPlaying) {
      player.pause();
    } else {
      await player.play({ id: "voice-note", src });
    }
  };

  const handleSeek = (time: number) => {
    if (!isActive) {
      player.play({ id: "voice-note", src });
    }
    player.seek(time);
  };

  const pickSpeed = (s: number) => {
    player.setPlaybackRate(s);
    setShowSpeedPicker(false);
  };

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="bg-primary/5 border-b px-5 py-3">
        <p className="text-sm text-muted-foreground">
          The patient has recorded a voice note to explain their condition and
          symptoms in their own words.
        </p>
      </div>
      <div className="p-4 space-y-3">
        <div className="flex items-center gap-3">
          <button
            onClick={togglePlay}
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform hover:scale-105 active:scale-95"
          >
            {isPlaying ? (
              <IconPlayerPauseFilled className="size-4" />
            ) : (
              <IconPlayerPlayFilled className="size-4" />
            )}
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{title}</p>
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <IconMicrophone className="size-3" />
              Patient Recording
            </p>
          </div>
          <div className="shrink-0">
            {showSpeedPicker ? (
              <div className="flex items-center gap-0.5 rounded-full border bg-muted/50 p-0.5">
                {SPEED_OPTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => pickSpeed(s)}
                    className={`rounded-full px-2 py-0.5 text-xs tabular-nums font-medium transition-all ${
                      s === player.playbackRate
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            ) : (
              <button
                onClick={() => setShowSpeedPicker(true)}
                className="rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {player.playbackRate}x
              </button>
            )}
          </div>
          <div className="text-xs tabular-nums text-muted-foreground shrink-0">
            {formatTime(isActive ? currentTime : 0)} /{" "}
            {Number.isFinite(duration) ? formatTime(duration!) : "--:--"}
          </div>
        </div>

        <AudioScrubber
          data={waveformData.length > 0 ? waveformData : undefined}
          currentTime={isActive ? currentTime : 0}
          duration={Number.isFinite(duration) && duration! > 0 ? duration! : 100}
          onSeek={handleSeek}
          height={40}
          barWidth={3}
          barGap={2}
          barRadius={2}
          barColor="hsl(var(--muted-foreground))"
          showHandle={isPlaying || (isActive && currentTime > 0)}
        />

        {isUnsupported && (
          <p className="text-xs text-destructive">
            This audio can&apos;t be played in your current browser. Try
            opening this page in Chrome, or download the recording to listen.
          </p>
        )}
      </div>
    </div>
  );
}

interface VoiceNoteCardProps {
  src: string;
  title: string;
}

export function VoiceNoteCard({ src, title }: VoiceNoteCardProps) {
  return (
    <AudioPlayerProvider>
      <VoiceNoteCardInner src={src} title={title} />
    </AudioPlayerProvider>
  );
}
