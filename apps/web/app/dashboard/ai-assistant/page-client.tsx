"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  IconMessageChatbot,
  IconSend2,
  IconPlus,
  IconLoader2,
  IconFileDescription,
  IconMessageQuestion,
  IconPill,
  IconAlertCircle,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Textarea } from "@workspace/ui/components/textarea";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { Badge } from "@workspace/ui/components/badge";
import { Separator } from "@workspace/ui/components/separator";
import { useLocale } from "@/components/providers/locale-provider";
import { sendMessage, getConversationList, getConversationMessages } from "@/lib/actions/chat";

interface ActiveProfile {
  id: string;
  firstName: string;
  lastName: string;
}

interface ChatSource {
  document_id: string;
  document_title: string;
  page: number | null;
  relevance_score: number;
  excerpt: string;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
  created_at: string;
}

interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export function AIAssistantPageClient({
  activeProfile,
}: {
  activeProfile: ActiveProfile | null;
}) {
  const { t, direction } = useLocale();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Load conversations on mount
  useEffect(() => {
    if (!activeProfile) return;
    let mounted = true;

    async function load() {
      const result = await getConversationList(activeProfile!.id);
      if (mounted && result.success && result.conversations) {
        setConversations(result.conversations);
      }
    }

    load();
    return () => { mounted = false; };
  }, [activeProfile]);

  // Load messages when conversation changes
  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }
    let mounted = true;

    async function load() {
      setIsLoading(true);
      const result = await getConversationMessages(activeConversationId!);
      if (mounted) {
        if (result.success && result.messages) {
          setMessages(
            result.messages.map((m) => ({
              ...m,
              role: m.role as "user" | "assistant",
              sources: m.sources ?? [],
            }))
          );
        }
        setIsLoading(false);
      }
    }

    load();
    return () => { mounted = false; };
  }, [activeConversationId]);

  const handleSend = async () => {
    if (!input.trim() || !activeProfile || isSending) return;

    const userMessage: Message = {
      id: `temp-${Date.now()}`,
      role: "user",
      content: input.trim(),
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsSending(true);
    setError(null);

    const result = await sendMessage(
      activeProfile.id,
      userMessage.content,
      activeConversationId ?? undefined
    );

    if (result.success && result.response) {
      const assistantMessage: Message = {
        id: `resp-${Date.now()}`,
        role: "assistant",
        content: result.response,
        sources: result.sources,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMessage]);

      // If this was a new conversation, set the conversation ID and refresh list
      if (!activeConversationId && result.conversationId) {
        setActiveConversationId(result.conversationId);
        const listResult = await getConversationList(activeProfile.id);
        if (listResult.success && listResult.conversations) {
          setConversations(listResult.conversations);
        }
      }
    } else {
      setError(result.error ?? t("aiAssistant.chat.errorSending"));
      // Remove the optimistic user message on error
      setMessages((prev) => prev.filter((m) => m.id !== userMessage.id));
    }

    setIsSending(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
    setError(null);
    setShowSidebar(false);
  };

  const handleSelectConversation = (id: string) => {
    setActiveConversationId(id);
    setError(null);
    setShowSidebar(false);
  };

  const handleSuggestion = (text: string) => {
    setInput(text);
    textareaRef.current?.focus();
  };

  // No profile state
  if (!activeProfile) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4">
        <IconAlertCircle className="h-12 w-12 text-muted-foreground" />
        <h2 className="text-lg font-semibold">{t("aiAssistant.chat.noProfile")}</h2>
        <p className="text-sm text-muted-foreground">{t("aiAssistant.chat.noProfileDesc")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 overflow-hidden" dir={direction}>
      {/* Sidebar - conversations list */}
      <div
        className={`${
          showSidebar ? "flex" : "hidden"
        } md:flex w-72 shrink-0 flex-col border-e bg-muted/30`}
      >
        <div className="flex items-center justify-between p-3">
          <h2 className="text-sm font-semibold">{t("aiAssistant.chat.conversations")}</h2>
          <Button variant="ghost" size="icon" onClick={handleNewConversation} title={t("aiAssistant.chat.newConversation")}>
            <IconPlus className="h-4 w-4" />
          </Button>
        </div>
        <Separator />
        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {conversations.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                {t("aiAssistant.chat.noConversations")}
              </p>
            ) : (
              conversations.map((conv) => (
                <button
                  key={conv.id}
                  onClick={() => handleSelectConversation(conv.id)}
                  className={`w-full rounded-md px-3 py-2 text-start text-sm transition-colors hover:bg-muted ${
                    activeConversationId === conv.id ? "bg-muted font-medium" : ""
                  }`}
                >
                  <span className="line-clamp-1">{conv.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(conv.updated_at).toLocaleDateString()}
                  </span>
                </button>
              ))
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Main chat area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Header */}
        <div className="flex items-center gap-3 border-b px-4 py-3">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setShowSidebar(!showSidebar)}
          >
            <IconMessageChatbot className="h-5 w-5" />
          </Button>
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

        {/* Messages */}
        <ScrollArea className="flex-1">
          <div className="mx-auto max-w-3xl px-4 py-6 space-y-6">
            {isLoading ? (
              <div className="flex justify-center py-12">
                <IconLoader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : messages.length === 0 ? (
              /* Welcome state */
              <div className="flex flex-col items-center justify-center gap-6 py-12">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                  <IconMessageChatbot className="h-8 w-8 text-primary" />
                </div>
                <div className="text-center space-y-2">
                  <h2 className="text-lg font-semibold">{t("aiAssistant.chat.welcomeTitle")}</h2>
                  <p className="text-sm text-muted-foreground max-w-md">
                    {t("aiAssistant.chat.welcomeDesc")}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <SuggestionChip
                    icon={<IconFileDescription className="h-4 w-4" />}
                    text={t("aiAssistant.chat.suggestions.labResults")}
                    onClick={() => handleSuggestion(t("aiAssistant.chat.suggestions.labResults"))}
                  />
                  <SuggestionChip
                    icon={<IconPill className="h-4 w-4" />}
                    text={t("aiAssistant.chat.suggestions.medications")}
                    onClick={() => handleSuggestion(t("aiAssistant.chat.suggestions.medications"))}
                  />
                  <SuggestionChip
                    icon={<IconMessageQuestion className="h-4 w-4" />}
                    text={t("aiAssistant.chat.suggestions.abnormal")}
                    onClick={() => handleSuggestion(t("aiAssistant.chat.suggestions.abnormal"))}
                  />
                </div>
              </div>
            ) : (
              /* Message list */
              messages.map((msg) => (
                <ChatMessage key={msg.id} message={msg} t={t} />
              ))
            )}

            {/* Thinking indicator */}
            {isSending && (
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                  <IconMessageChatbot className="h-4 w-4 text-primary" />
                </div>
                <div className="flex items-center gap-2 rounded-lg bg-muted px-4 py-3 text-sm">
                  <IconLoader2 className="h-4 w-4 animate-spin" />
                  {t("aiAssistant.chat.thinking")}
                </div>
              </div>
            )}

            {/* Error message */}
            {error && (
              <div className="flex justify-center">
                <p className="text-sm text-destructive">{error}</p>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Input area */}
        <div className="border-t bg-background p-4">
          <div className="mx-auto max-w-3xl">
            <div className="flex items-end gap-2">
              <Textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t("aiAssistant.chat.placeholder")}
                className="min-h-[44px] max-h-[160px] resize-none"
                rows={1}
                disabled={isSending}
              />
              <Button
                onClick={handleSend}
                disabled={!input.trim() || isSending}
                size="icon"
                className="shrink-0"
              >
                {isSending ? (
                  <IconLoader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <IconSend2 className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SuggestionChip({
  icon,
  text,
  onClick,
}: {
  icon: React.ReactNode;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 rounded-full border bg-background px-4 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {icon}
      <span>{text}</span>
    </button>
  );
}

function ChatMessage({
  message,
  t,
}: {
  message: Message;
  t: (key: string) => string;
}) {
  const isUser = message.role === "user";

  return (
    <div className={`flex items-start gap-3 ${isUser ? "flex-row-reverse" : ""}`}>
      {/* Avatar */}
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          isUser ? "bg-foreground text-background" : "bg-primary/10"
        }`}
      >
        {isUser ? (
          <span className="text-xs font-medium">U</span>
        ) : (
          <IconMessageChatbot className="h-4 w-4 text-primary" />
        )}
      </div>

      {/* Content */}
      <div className={`flex flex-col gap-2 max-w-[85%] ${isUser ? "items-end" : ""}`}>
        <div
          className={`rounded-lg px-4 py-3 text-sm whitespace-pre-wrap ${
            isUser ? "bg-foreground text-background" : "bg-muted"
          }`}
        >
          {message.content}
        </div>

        {/* Source citations */}
        {message.sources && message.sources.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">{t("aiAssistant.chat.sources")}</p>
            <div className="flex flex-wrap gap-1.5">
              {message.sources.map((source, i) => (
                <Badge key={i} variant="secondary" className="text-xs font-normal">
                  <IconFileDescription className="me-1 h-3 w-3" />
                  {source.document_title}
                  {source.page != null && ` p.${source.page}`}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
