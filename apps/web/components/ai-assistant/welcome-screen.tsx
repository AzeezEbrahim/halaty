"use client";

import {
  IconMessageChatbot,
  IconFileDescription,
  IconPill,
  IconMessageQuestion,
  IconStethoscope,
  IconReportMedical,
} from "@tabler/icons-react";
import { useLocale } from "@/components/providers/locale-provider";

interface WelcomeScreenProps {
  onSuggestion: (text: string) => void;
}

export function WelcomeScreen({ onSuggestion }: WelcomeScreenProps) {
  const { t } = useLocale();

  const suggestions = [
    {
      icon: <IconFileDescription className="h-4 w-4" />,
      key: "labResults",
    },
    {
      icon: <IconPill className="h-4 w-4" />,
      key: "medications",
    },
    {
      icon: <IconMessageQuestion className="h-4 w-4" />,
      key: "abnormal",
    },
    {
      icon: <IconStethoscope className="h-4 w-4" />,
      key: "diagnosis",
    },
    {
      icon: <IconReportMedical className="h-4 w-4" />,
      key: "summary",
    },
  ];

  return (
    <div className="flex flex-col items-center justify-center gap-6 py-12">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
        <IconMessageChatbot className="h-8 w-8 text-primary" />
      </div>
      <div className="text-center space-y-2">
        <h2 className="text-lg font-semibold">
          {t("aiAssistant.chat.welcomeTitle")}
        </h2>
        <p className="text-sm text-muted-foreground max-w-md">
          {t("aiAssistant.chat.welcomeDesc")}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2 max-w-lg">
        {suggestions.map((s) => {
          const text = t(`aiAssistant.chat.suggestions.${s.key}`);
          // Only render if the translation key resolves to actual text
          if (text === `aiAssistant.chat.suggestions.${s.key}`) return null;
          return (
            <button
              key={s.key}
              onClick={() => onSuggestion(text)}
              className="flex items-center gap-2 rounded-full border bg-background px-4 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {s.icon}
              <span>{text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
