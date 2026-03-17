"use client";

import { type FC } from "react";
import {
  ThreadPrimitive,
  useComposerRuntime,
} from "@assistant-ui/react";
import {
  IconMessageChatbot,
  IconPlus,
  IconLoader2,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { useLocale } from "@/components/providers/locale-provider";
import { useChatContext } from "./chat-provider";
import { UserMessage, AssistantMessage } from "./chat-message";
import { ChatComposer, DragDropOverlay } from "./chat-composer";
import { WelcomeScreen } from "./welcome-screen";

export const ChatThread: FC = () => {
  const { t } = useLocale();
  const { activeProfile, handleNewConversation, error } = useChatContext();

  return (
    <div className="relative flex flex-1 flex-col min-w-0">
      {/* Drag-drop overlay for the entire chat area */}
      <DragDropOverlay />
      {/* Header */}
      <ChatThreadHeader />

      {/* Messages */}
      <ThreadPrimitive.Viewport className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-6 space-y-6">
          <ThreadPrimitive.Empty>
            <EmptyState />
          </ThreadPrimitive.Empty>

          <ThreadPrimitive.Messages
            components={{
              UserMessage,
              AssistantMessage,
            }}
          />

          {/* Thinking indicator */}
          <ThreadPrimitive.If running>
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <IconMessageChatbot className="h-4 w-4 text-primary" />
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-muted px-4 py-3 text-sm">
                <IconLoader2 className="h-4 w-4 animate-spin" />
                {t("aiAssistant.chat.thinking")}
              </div>
            </div>
          </ThreadPrimitive.If>

          {/* Error message */}
          {error && (
            <div className="flex justify-center">
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}
        </div>
      </ThreadPrimitive.Viewport>

      {/* Composer */}
      <ChatComposer />
    </div>
  );
};

// ── Header ─────────────────────────────────────────────────────────────

const ChatThreadHeader: FC = () => {
  const { t } = useLocale();
  const { activeProfile, handleNewConversation } = useChatContext();

  return (
    <div className="flex items-center gap-3 border-b px-4 py-3">
      <div className="flex-1 min-w-0">
        <h1 className="text-sm font-semibold">{t("aiAssistant.title")}</h1>
        <p className="text-xs text-muted-foreground truncate">
          {activeProfile.firstName} {activeProfile.lastName}
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={handleNewConversation}>
        <IconPlus className="h-4 w-4 me-1" />
        {t("aiAssistant.chat.newConversation")}
      </Button>
    </div>
  );
};

// ── Empty State (Welcome + Suggestions) ────────────────────────────────

const EmptyState: FC = () => {
  const composerRuntime = useComposerRuntime();

  const handleSuggestion = (text: string) => {
    composerRuntime.setText(text);
    // Focus the composer input after setting text
    const input = document.querySelector(
      "[data-aui-composer-input]"
    ) as HTMLTextAreaElement | null;
    input?.focus();
  };

  return <WelcomeScreen onSuggestion={handleSuggestion} />;
};
