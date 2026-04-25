"use client";

import * as React from "react";
import {
  ControlBar,
  GridLayout,
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  useTracks,
} from "@livekit/components-react";
import "@livekit/components-styles";
import { AudioPresets, Track } from "livekit-client";
import { IconCopy, IconX } from "@tabler/icons-react";
import { toast } from "sonner";

/**
 * LiveKit room options tuned for medical consultation:
 *  - audioCaptureDefaults: turn on browser-side DSP (echo cancel, noise
 *    suppress, AGC) and request a 48kHz mono mic so we don't lose detail.
 *  - publishDefaults.audioPreset: musicHighQualityMono = 64kbps Opus mono,
 *    much clearer than the default `speech` (24kbps) which can sound muffled
 *    on names and numbers — the things doctors care about. RED (forward
 *    error correction) helps over flaky connections.
 *  - dtx: false — DTX (discontinuous transmission) saves bandwidth by not
 *    sending silence, but causes mid-word clipping when the noise floor is
 *    high. Off = always send.
 */
const ROOM_OPTIONS = {
  audioCaptureDefaults: {
    autoGainControl: true,
    echoCancellation: true,
    noiseSuppression: true,
    sampleRate: 48000,
    channelCount: 1,
  },
  publishDefaults: {
    audioPreset: AudioPresets.musicHighQuality,
    dtx: false,
    red: true,
  },
} as const;

import { Button } from "@workspace/ui/components/button";

interface LiveCallSurfaceProps {
  serverUrl: string;
  token: string;
  /** Closes the modal/surface. Disconnect happens automatically via LiveKitRoom unmount. */
  onClose: () => void;
  /** Optional: title to show in the corner. */
  title?: string;
}

/**
 * The actual in-call UI. Wraps `LiveKitRoom` from `@livekit/components-react`
 * with sensible defaults:
 *
 *   - mic ON, camera OFF on join (conf-call convention)
 *   - grid layout for video tiles
 *   - prebuilt control bar (mute, camera, screen share, leave)
 *   - audio renderer mounted so remote audio actually plays
 *
 * Used by both patient and doctor — only the JWT differs.
 */
export function LiveCallSurface({ serverUrl, token, onClose, title }: LiveCallSurfaceProps) {
  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      {/* Top bar: title + copy link + close */}
      <div className="flex items-center justify-between border-b px-4 py-2 shrink-0 gap-2">
        <div className="text-sm font-medium truncate">{title ?? "Consultation Room"}</div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(window.location.href);
                toast.success("Meeting link copied");
              } catch {
                toast.error("Couldn't copy link");
              }
            }}
            aria-label="Copy meeting link"
            title="Copy meeting link"
          >
            <IconCopy className="h-4 w-4 sm:me-2" />
            <span className="hidden sm:inline">Meeting link</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close consultation"
          >
            <IconX className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <LiveKitRoom
        serverUrl={serverUrl}
        token={token}
        connect
        audio
        video={false}
        options={ROOM_OPTIONS}
        // Defensive: closing the modal triggers LiveKitRoom unmount which
        // disconnects; this also catches the doctor clicking the prebuilt
        // "leave" button in ControlBar.
        onDisconnected={onClose}
        className="flex-1 flex flex-col bg-background"
      >
        <RoomAudioRenderer />
        <div className="flex-1 min-h-0 p-2">
          <CallTileGrid />
        </div>
        {/* Default variation (not "minimal") gives a chevron next to each
            mic/camera button that opens the device picker — important on
            laptops with multiple cameras (Continuity Camera, FaceTime HD,
            virtual cams), where LiveKit's auto-pick often grabs the wrong
            one and the user can't recover. The same chevron also makes
            the toggle behaviour visually obvious so people don't think
            they're stuck once the camera is on. */}
        <ControlBar
          variation="verbose"
          controls={{ leave: true, microphone: true, camera: true, screenShare: false, settings: false }}
        />
      </LiveKitRoom>
    </div>
  );
}

function CallTileGrid() {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );
  return (
    <GridLayout tracks={tracks} className="h-full">
      <ParticipantTile />
    </GridLayout>
  );
}
