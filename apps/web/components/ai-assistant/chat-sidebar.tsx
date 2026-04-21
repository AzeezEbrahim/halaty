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
    <div className="hidden md:flex w-72 shrink-0 flex-col border-e bg-muted/30 h-full overflow-hidden">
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
      <ScrollArea className="flex-1 min-h-0">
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
            <GroupedConversations
              conversations={regularConversations}
              activeConversationId={activeConversationId}
              onSelect={setActiveConversationId}
            />
          )}

          {/* Archived conversations removed per user request */}
        </div>
      </ScrollArea>
    </div>
  );
};

// ── Date Grouping ───────────────────────────────────────────────────────

function getDateGroup(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return 'This Week';
  if (diffDays < 30) return 'This Month';
  return 'Older';
}

interface GroupedConversationsProps {
  conversations: Array<{
    id: string;
    title: string;
    updated_at: string;
    message_count: number;
    share_token?: string | null;
  }>;
  activeConversationId: string | null;
  onSelect: (id: string) => void;
}

const GroupedConversations: FC<GroupedConversationsProps> = ({
  conversations,
  activeConversationId,
  onSelect,
}) => {
  const groups = useMemo(() => {
    const map = new Map<string, typeof conversations>();
    for (const conv of conversations) {
      const group = getDateGroup(conv.updated_at);
      if (!map.has(group)) map.set(group, []);
      map.get(group)!.push(conv);
    }
    return map;
  }, [conversations]);

  return (
    <>
      {Array.from(groups.entries()).map(([group, convs]) => (
        <div key={group}>
          <p className="px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {group}
          </p>
          {convs.map((conv) => (
            <ConversationItem
              key={conv.id}
              id={conv.id}
              title={conv.title}
              updatedAt={conv.updated_at}
              messageCount={conv.message_count}
              isActive={activeConversationId === conv.id}
              isArchived={false}
              shareToken={conv.share_token}
              onClick={() => onSelect(conv.id)}
            />
          ))}
        </div>
      ))}
    </>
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
      className={`group flex w-full items-center gap-2 rounded-md px-3 py-2 text-start text-sm transition-colors cursor-pointer hover:bg-muted ${
        isActive ? "bg-muted font-medium" : ""
      }`}
    >
      <div className="min-w-0 flex-1">
        <span className="line-clamp-1 text-sm">{title}</span>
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
