"use client";

import { useState, useCallback, useEffect, useRef, type FC } from "react";
import { IconX, IconActivity } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { useLocale } from "@/components/providers/locale-provider";
import { useChatContext } from "./chat-provider";
import {
  useSession,
  SessionProvider,
  useVoiceAssistant,
  useLocalParticipant,
  RoomAudioRenderer,
} from "@livekit/components-react";
import { TokenSource, type TokenSourceFetchOptions, type LocalAudioTrack } from "livekit-client";
import type { AgentState } from "@livekit/components-react";
import { AgentAudioVisualizerWave } from "@/components/agents-ui/agent-audio-visualizer-wave";

// ── Token source factory ─────────────────────────────────────────────────

function createTokenSource(profileId: string, locale: string) {
  return TokenSource.custom(async () => {
    const res = await fetch("/api/chat/voice-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profileId, locale }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Unknown error" }));
      throw new Error(err.error || "Failed to get voice token");
    }
    const data = await res.json();
    return { serverUrl: data.serverUrl, participantToken: data.token };
  });
}

// ── Main export (trigger button or overlay) ──────────────────────────────

export const VoiceChatOverlay: FC = () => {
  const { t, locale } = useLocale();
  const { activeProfile } = useChatContext();
  const [isOpen, setIsOpen] = useState(false);

  const handleOpen = useCallback(() => {
    setIsOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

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

  return (
    <VoiceSession
      profileId={activeProfile.id}
      locale={locale}
      onClose={handleClose}
    />
  );
};

// ── Session wrapper ──────────────────────────────────────────────────────

function VoiceSession({
  profileId,
  locale,
  onClose,
}: {
  profileId: string;
  locale: string;
  onClose: () => void;
}) {
  const tokenSourceRef = useRef(createTokenSource(profileId, locale));
  const agentName = process.env.NEXT_PUBLIC_VOICE_AGENT_NAME || "health-assistant";

  const session = useSession(tokenSourceRef.current, {
    agentName,
  } as TokenSourceFetchOptions);

  // Auto-start session on mount
  useEffect(() => {
    session.start();
    return () => {
      session.end();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <SessionProvider session={session}>
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/95 backdrop-blur-sm">
        {/* Close button */}
        <div className="absolute top-4 end-4 z-10">
          <Button variant="ghost" size="icon" onClick={onClose}>
            <IconX className="h-5 w-5" />
          </Button>
        </div>

        {/* Agent visualizer + state */}
        <AgentView />

        {/* Required: renders agent audio output */}
        <RoomAudioRenderer />
      </div>
    </SessionProvider>
  );
}

// ── Agent view (visualizer + status) ─────────────────────────────────────

function AgentView() {
  const { t } = useLocale();
  const { state, audioTrack } = useVoiceAssistant();
  const { microphoneTrack } = useLocalParticipant();

  // When listening (user speaking), show user's mic; when agent speaking, show agent's track
  const userMicTrack = microphoneTrack?.track as LocalAudioTrack | undefined;
  const activeTrack = state === "listening" ? userMicTrack : audioTrack;
  // Force "speaking" state when user talks so the wave reacts to volume
  const visualizerState = state === "listening" ? "speaking" as AgentState : state;

  const stateLabel = getStateLabel(state, t);
  const stateColor = getStateColor(state);

  return (
    <div className="flex flex-col items-center gap-8">
      {/* Wave visualizer */}
      <AgentAudioVisualizerWave
        size="lg"
        state={visualizerState}
        audioTrack={activeTrack}
      />

      {/* Status indicator */}
      <div className="flex items-center gap-2">
        <div className={`h-2.5 w-2.5 rounded-full ${stateColor}`} />
        <span className="text-sm font-medium text-muted-foreground">
          {stateLabel}
        </span>
      </div>

    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────

function getStateLabel(
  state: AgentState,
  t: (key: string) => string,
): string {
  switch (state) {
    case "connecting":
    case "initializing":
      return t("aiAssistant.voice.connecting");
    case "listening":
      return t("aiAssistant.voice.listening");
    case "thinking":
      return t("aiAssistant.voice.thinking");
    case "speaking":
      return t("aiAssistant.voice.speaking");
    default:
      return t("aiAssistant.voice.listening");
  }
}

function getStateColor(state: AgentState): string {
  switch (state) {
    case "connecting":
    case "initializing":
      return "bg-yellow-500 animate-pulse";
    case "listening":
      return "bg-green-500";
    case "thinking":
      return "bg-blue-500 animate-pulse";
    case "speaking":
      return "bg-green-500 animate-pulse";
    default:
      return "bg-muted-foreground";
  }
}
