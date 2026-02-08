"use client";

import * as React from "react";
import {
  IconX,
  IconMicrophone,
  IconPlayerPlayFilled,
  IconPlayerPauseFilled,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import {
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

interface AudioMiniPlayerProps {
  title: string;
  onClose: () => void;
  className?: string;
}

export function AudioMiniPlayer({
  title,
  onClose,
  className,
}: AudioMiniPlayerProps) {
  const player = useAudioPlayer();
  const currentTime = useAudioPlayerTime();
  const [showSpeedPicker, setShowSpeedPicker] = React.useState(false);

  const audioSrc = player.activeItem?.src;
  const waveformData = useWaveformData(audioSrc);

  const duration = player.duration;
  const isPlaying = player.isPlaying;

  const togglePlay = async () => {
    if (isPlaying) {
      player.pause();
    } else {
      player.play();
    }
  };

  const handleSeek = (time: number) => {
    player.seek(time);
  };

  const pickSpeed = (s: number) => {
    player.setPlaybackRate(s);
    setShowSpeedPicker(false);
  };

  return (
    <div
      className={cn(
        "fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[min(420px,calc(100%-2rem))]",
        "rounded-xl border bg-background/95 shadow-lg backdrop-blur-xl",
        "animate-in fade-in slide-in-from-top-4 duration-300 ease-out",
        className
      )}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-2 end-2 z-10 flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <IconX className="size-3.5" />
      </button>

      <div className="p-4 space-y-3">
        <div className="flex items-center gap-3">
          {/* Play/pause circle */}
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

          {/* Title + subtitle */}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate" dir="auto">
              {title}
            </p>
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <IconMicrophone className="size-3" />
              Voice Note
            </p>
          </div>

          {/* Speed picker */}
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

          {/* Time */}
          <div className="text-xs tabular-nums text-muted-foreground shrink-0">
            {formatTime(currentTime)} /{" "}
            {Number.isFinite(duration) ? formatTime(duration!) : "--:--"}
          </div>
        </div>

        <AudioScrubber
          data={waveformData.length > 0 ? waveformData : undefined}
          currentTime={currentTime}
          duration={
            Number.isFinite(duration) && duration! > 0 ? duration! : 100
          }
          onSeek={handleSeek}
          height={40}
          barWidth={3}
          barGap={2}
          barRadius={2}
          barColor="hsl(var(--muted-foreground))"
          showHandle={isPlaying || currentTime > 0}
        />
      </div>
    </div>
  );
}
