"use client";

import { useState, useMemo, type FC } from "react";
import {
  IconPlus,
  IconSearch,
  IconArchive,
  IconChevronDown,
  IconChevronUp,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { Separator } from "@workspace/ui/components/separator";
import { useLocale } from "@/components/providers/locale-provider";
import { useChatContext } from "./chat-provider";
import { ConversationMenu } from "./conversation-menu";

export const ChatSidebar: FC = () => {
  const { t } = useLocale();
  const {
    conversations,
    activeConversationId,
    setActiveConversationId,
    handleNewConversation,
  } = useChatContext();

  const [searchQuery, setSearchQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const regularConversations = useMemo(
    () =>
      conversations
        .filter((c) => !c.is_archived)
        .filter(
          (c) =>
            !searchQuery ||
            c.title.toLowerCase().includes(searchQuery.toLowerCase())
        ),
    [conversations, searchQuery]
  );

  const archivedConversations = useMemo(
    () =>
      conversations
        .filter((c) => c.is_archived)
        .filter(
          (c) =>
            !searchQuery ||
            c.title.toLowerCase().includes(searchQuery.toLowerCase())
        ),
    [conversations, searchQuery]
  );

  return (
    <div className="hidden md:flex w-72 shrink-0 flex-col border-e bg-muted/30">
      {/* Header */}
      <div className="flex items-center justify-between p-3">
        <h2 className="text-sm font-semibold">
          {t("aiAssistant.chat.conversations")}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleNewConversation}
          title={t("aiAssistant.chat.newConversation")}
        >
          <IconPlus className="h-4 w-4" />
        </Button>
      </div>

      {/* Search */}
      <div className="px-3 pb-2">
        <div className="relative">
          <IconSearch className="absolute start-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value)}
            placeholder={t("aiAssistant.chat.searchConversations")}
            className="h-8 ps-8 text-xs"
          />
        </div>
      </div>

      <Separator />

      {/* Conversation list */}
      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          {regularConversations.length === 0 && !searchQuery ? (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              {t("aiAssistant.chat.noConversations")}
            </p>
          ) : regularConversations.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-muted-foreground">
              {t("aiAssistant.chat.noSearchResults")}
            </p>
          ) : (
            regularConversations.map((conv) => (
              <ConversationItem
                key={conv.id}
                id={conv.id}
                title={conv.title}
                updatedAt={conv.updated_at}
                messageCount={conv.message_count}
                isActive={activeConversationId === conv.id}
                isArchived={false}
                shareToken={conv.share_token}
                onClick={() => setActiveConversationId(conv.id)}
              />
            ))
          )}

          {/* Archived section */}
          {archivedConversations.length > 0 && (
            <>
              <button
                onClick={() => setShowArchived(!showArchived)}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <IconArchive className="h-3.5 w-3.5" />
                <span>
                  {t("aiAssistant.chat.archived")} (
                  {archivedConversations.length})
                </span>
                {showArchived ? (
                  <IconChevronUp className="ms-auto h-3.5 w-3.5" />
                ) : (
                  <IconChevronDown className="ms-auto h-3.5 w-3.5" />
                )}
              </button>

              {showArchived &&
                archivedConversations.map((conv) => (
                  <ConversationItem
                    key={conv.id}
                    id={conv.id}
                    title={conv.title}
                    updatedAt={conv.updated_at}
                    messageCount={conv.message_count}
                    isActive={activeConversationId === conv.id}
                    isArchived
                    shareToken={conv.share_token}
                    onClick={() => setActiveConversationId(conv.id)}
                  />
                ))}
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
};

// ── Conversation Item ──────────────────────────────────────────────────

interface ConversationItemProps {
  id: string;
  title: string;
  updatedAt: string;
  messageCount: number;
  isActive: boolean;
  isArchived: boolean;
  shareToken?: string | null;
  onClick: () => void;
}

const ConversationItem: FC<ConversationItemProps> = ({
  id,
  title,
  updatedAt,
  messageCount,
  isActive,
  isArchived,
  shareToken,
  onClick,
}) => {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className={`group flex w-full items-center gap-2 rounded-md px-3 py-2 text-start text-sm transition-colors hover:bg-muted ${
        isActive ? "bg-muted font-medium" : ""
      }`}
    >
      <div className="min-w-0 flex-1">
        <span className="line-clamp-1 text-sm">{title}</span>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{new Date(updatedAt).toLocaleDateString()}</span>
          {messageCount > 0 && <span>&middot; {messageCount}</span>}
        </div>
      </div>
      <ConversationMenu
        conversationId={id}
        title={title}
        isArchived={isArchived}
        shareToken={shareToken}
      />
    </div>
  );
};
