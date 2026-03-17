"use client";

import { useCallback, useEffect, useState, type FC } from "react";
import {
  IconFolder,
  IconPill,
  IconRadioactive,
  IconTestPipe,
  IconMicrophone,
  IconLoader2,
} from "@tabler/icons-react";
import { useLocale } from "@/components/providers/locale-provider";
import type { ContextReference } from "./chat-provider";

interface MentionPopupProps {
  query: string;
  profileId: string;
  onSelect: (ref: ContextReference) => void;
  onClose: () => void;
}

interface SearchResult {
  type: string;
  id: string;
  title: string;
  subtitle?: string;
}

function getTypeIcon(type: string) {
  switch (type) {
    case "document":
      return <IconFolder className="h-4 w-4 text-blue-500" />;
    case "medication":
      return <IconPill className="h-4 w-4 text-green-500" />;
    case "imaging":
      return <IconRadioactive className="h-4 w-4 text-purple-500" />;
    case "lab_result":
      return <IconTestPipe className="h-4 w-4 text-orange-500" />;
    case "voice_note":
      return <IconMicrophone className="h-4 w-4 text-rose-500" />;
    default:
      return <IconFolder className="h-4 w-4 text-muted-foreground" />;
  }
}

function getTypeLabel(type: string, t: (key: string) => string) {
  switch (type) {
    case "document":
      return t("aiAssistant.chat.mentionTypes.documents");
    case "medication":
      return t("aiAssistant.chat.mentionTypes.medications");
    case "imaging":
      return t("aiAssistant.chat.mentionTypes.imaging");
    case "lab_result":
      return t("aiAssistant.chat.mentionTypes.labResults");
    case "voice_note":
      return t("aiAssistant.chat.mentionTypes.voiceNotes");
    default:
      return type;
  }
}

export const MentionPopup: FC<MentionPopupProps> = ({
  query,
  profileId,
  onSelect,
  onClose,
}) => {
  const { t } = useLocale();
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Search when query changes (debounced 300ms, empty query fetches recent records)
  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);

    const timer = setTimeout(() => {
      fetch(
        `/api/chat/context-search?q=${encodeURIComponent(query)}&profileId=${encodeURIComponent(profileId)}`,
        { signal: controller.signal }
      )
        .then((res) => {
          if (!res.ok) throw new Error(`Search failed: ${res.status}`);
          return res.json();
        })
        .then((data) => {
          setResults(Array.isArray(data) ? data : []);
          setSelectedIndex(0);
        })
        .catch(() => {
          // Ignore abort/auth errors — just show empty results
          setResults([]);
        })
        .finally(() => setIsLoading(false));
    }, query.length > 0 ? 300 : 0); // No debounce for initial empty query (recent records)

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, profileId]);

  // Keyboard navigation
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, results.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === "Enter" && results.length > 0) {
        e.preventDefault();
        const item = results[selectedIndex];
        if (item) {
          onSelect({ type: item.type, id: item.id, title: item.title });
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [results, selectedIndex, onSelect, onClose]);

  // Close on click outside
  const handleBackdropClick = useCallback(() => {
    onClose();
  }, [onClose]);

  // Group results by type
  const grouped = results.reduce(
    (acc, item) => {
      if (!acc[item.type]) acc[item.type] = [];
      acc[item.type]!.push(item);
      return acc;
    },
    {} as Record<string, SearchResult[]>
  );

  let globalIndex = 0;

  return (
    <>
      {/* Invisible backdrop to close on click outside */}
      <div className="fixed inset-0 z-40" onClick={handleBackdropClick} />

      <div className="absolute bottom-full start-0 z-50 mb-1 w-80 rounded-lg border bg-popover shadow-lg">
        <div className="p-2">
          <p className="px-2 pb-1.5 text-xs font-medium text-muted-foreground">
            {t("aiAssistant.chat.mentionSearch")}
          </p>

          {isLoading ? (
            <div className="flex items-center justify-center py-4">
              <IconLoader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          ) : results.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-muted-foreground">
              {query.length > 0
                ? t("aiAssistant.chat.mentionNoResults")
                : t("aiAssistant.chat.mentionHint")}
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              {Object.entries(grouped).map(([type, items]) => (
                <div key={type}>
                  <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {getTypeLabel(type, t)}
                  </p>
                  {items.map((item) => {
                    const idx = globalIndex++;
                    return (
                      <button
                        key={item.id}
                        className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm transition-colors ${
                          idx === selectedIndex
                            ? "bg-accent text-accent-foreground"
                            : "hover:bg-muted"
                        }`}
                        onClick={() =>
                          onSelect({
                            type: item.type,
                            id: item.id,
                            title: item.title,
                          })
                        }
                      >
                        {getTypeIcon(item.type)}
                        <div className="min-w-0 flex-1">
                          <span className="line-clamp-1 text-sm">
                            {item.title}
                          </span>
                          {item.subtitle && (
                            <span className="line-clamp-1 text-xs text-muted-foreground">
                              {item.subtitle}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
