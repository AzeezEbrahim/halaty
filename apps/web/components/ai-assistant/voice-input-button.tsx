"use client";

import { useCallback, useEffect, useRef, useState, type FC } from "react";
import { IconMicrophone } from "@tabler/icons-react";
import { toast } from "sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { useLocale } from "@/components/providers/locale-provider";

interface VoiceInputButtonProps {
  onTranscript: (transcript: string) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SpeechRecognitionInstance = any;

// Feature detection
function getSpeechRecognition(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === "undefined") return null;
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).SpeechRecognition ??
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).webkitSpeechRecognition ??
    null
  );
}

export const VoiceInputButton: FC<VoiceInputButtonProps> = ({
  onTranscript,
}) => {
  const { t, locale } = useLocale();
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    setIsSupported(!!getSpeechRecognition());
  }, []);

  const toggleListening = useCallback(() => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognitionClass = getSpeechRecognition();
    if (!SpeechRecognitionClass) return;

    const recognition = new SpeechRecognitionClass();
    recognition.lang = locale === "ar" ? "ar-SA" : "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;

    let finalTranscript = "";

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result?.[0]) {
          if (result.isFinal) {
            finalTranscript += result[0].transcript;
          }
        }
      }

      // Send final transcript chunks as they complete
      if (finalTranscript) {
        onTranscript(finalTranscript);
        finalTranscript = "";
      }
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onerror = (event: any) => {
      setIsListening(false);
      const errorType = event?.error as string | undefined;
      if (errorType === "not-allowed" || errorType === "audio-capture") {
        toast.error(t("aiAssistant.chat.voiceNoMic"));
      } else if (errorType === "network") {
        toast.error(t("aiAssistant.chat.voiceNetworkError"));
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      // Flush any remaining final transcript
      if (finalTranscript) {
        onTranscript(finalTranscript);
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  }, [isListening, locale, onTranscript]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  if (!isSupported) return null;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={toggleListening}
          className={`rounded p-1 transition-colors ${
            isListening
              ? "text-destructive animate-pulse"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <IconMicrophone className="h-4 w-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent>
        {isListening
          ? t("aiAssistant.chat.voiceListening")
          : t("aiAssistant.chat.voiceStart")}
      </TooltipContent>
    </Tooltip>
  );
};
