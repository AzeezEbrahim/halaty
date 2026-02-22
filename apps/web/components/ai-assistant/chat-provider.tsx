"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  useExternalStoreRuntime,
  useExternalMessageConverter,
  AssistantRuntimeProvider,
  type ThreadMessageLike,
  type AppendMessage,
} from "@assistant-ui/react";
import {
  sendMessage,
  getConversationList,
  getConversationMessages,
  renameConversation,
  archiveConversation,
  unarchiveConversation,
  deleteConversation,
  shareConversation,
  unshareConversation,
} from "@/lib/actions/chat";

// ── Types ──────────────────────────────────────────────────────────────

export interface ActiveProfile {
  id: string;
  firstName: string;
  lastName: string;
}

export interface ChatSource {
  document_id: string;
  document_title: string;
  page: number | null;
  relevance_score: number;
  excerpt: string;
}

export interface ContextReference {
  type: string;
  id: string;
  title: string;
}

export interface ChatAttachment {
  file: File;
  preview?: string;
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
  is_archived?: boolean;
  share_token?: string | null;
}

// ── Context ────────────────────────────────────────────────────────────

interface ChatContextValue {
  activeProfile: ActiveProfile;
  conversations: Conversation[];
  activeConversationId: string | null;
  isLoadingConversations: boolean;
  error: string | null;
  contextReferences: ContextReference[];
  attachments: ChatAttachment[];
  setActiveConversationId: (id: string | null) => void;
  handleNewConversation: () => void;
  handleRename: (id: string, title: string) => Promise<void>;
  handleArchive: (id: string) => Promise<void>;
  handleUnarchive: (id: string) => Promise<void>;
  handleDelete: (id: string) => Promise<void>;
  handleShare: (id: string) => Promise<string | null>;
  handleUnshare: (id: string) => Promise<void>;
  addContextReference: (ref: ContextReference) => void;
  removeContextReference: (id: string) => void;
  clearContextReferences: () => void;
  addAttachment: (attachment: ChatAttachment) => void;
  removeAttachment: (index: number) => void;
  clearAttachments: () => void;
  refreshConversations: () => Promise<void>;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function useChatContext() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChatContext must be used within ChatProvider");
  return ctx;
}

// ── Message Converter ──────────────────────────────────────────────────

function convertMessage(msg: Message): ThreadMessageLike {
  const content: ThreadMessageLike["content"] = [
    { type: "text" as const, text: msg.content },
  ];

  // Add sources as data parts for the custom renderer to pick up
  if (msg.sources && msg.sources.length > 0) {
    return {
      role: msg.role,
      id: msg.id,
      content,
      createdAt: new Date(msg.created_at),
      metadata: {
        custom: { sources: msg.sources },
      },
    };
  }

  return {
    role: msg.role,
    id: msg.id,
    content,
    createdAt: new Date(msg.created_at),
  };
}

// ── Provider ───────────────────────────────────────────────────────────

export function ChatProvider({
  activeProfile,
  children,
}: {
  activeProfile: ActiveProfile;
  children: ReactNode;
}) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isLoadingConversations, setIsLoadingConversations] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contextReferences, setContextReferences] = useState<
    ContextReference[]
  >([]);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);

  // Load conversations
  const refreshConversations = useCallback(async () => {
    const result = await getConversationList(activeProfile.id);
    if (result.success && result.conversations) {
      setConversations(result.conversations as Conversation[]);
    }
    setIsLoadingConversations(false);
  }, [activeProfile.id]);

  useEffect(() => {
    refreshConversations();
  }, [refreshConversations]);

  // Load messages when active conversation changes
  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      return;
    }
    let mounted = true;

    async function load() {
      setIsLoadingMessages(true);
      const result = await getConversationMessages(activeConversationId!);
      if (mounted && result.success && result.messages) {
        setMessages(
          result.messages.map((m) => ({
            ...m,
            role: m.role as "user" | "assistant",
            sources: m.sources ?? [],
          }))
        );
      }
      if (mounted) setIsLoadingMessages(false);
    }

    load();
    return () => {
      mounted = false;
    };
  }, [activeConversationId]);

  // Convert messages for assistant-ui
  const threadMessages = useExternalMessageConverter({
    callback: convertMessage,
    messages,
    isRunning,
  });

  // Handle sending a new message
  const onNew = useCallback(
    async (message: AppendMessage) => {
      const textPart = message.content.find((p) => p.type === "text");
      const text = textPart && "text" in textPart ? textPart.text : "";
      if (!text.trim()) return;

      // Optimistic user message
      const tempId = `temp-${Date.now()}`;
      const userMsg: Message = {
        id: tempId,
        role: "user",
        content: text.trim(),
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsRunning(true);
      setError(null);

      const result = await sendMessage(
        activeProfile.id,
        text.trim(),
        activeConversationId ?? undefined,
        contextReferences.length > 0 ? contextReferences : undefined
      );

      if (result.success && result.response) {
        const assistantMsg: Message = {
          id: `resp-${Date.now()}`,
          role: "assistant",
          content: result.response,
          sources: result.sources,
          created_at: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);

        if (!activeConversationId && result.conversationId) {
          setActiveConversationId(result.conversationId);
          await refreshConversations();
        }
      } else {
        setError(result.error ?? "Failed to send message");
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
      }

      setIsRunning(false);
      setContextReferences([]);
      setAttachments([]);
    },
    [
      activeProfile.id,
      activeConversationId,
      contextReferences,
      refreshConversations,
    ]
  );

  // External store runtime
  const runtime = useExternalStoreRuntime({
    messages: threadMessages,
    isRunning,
    isLoading: isLoadingMessages,
    onNew,
    adapters: {
      threadList: {
        threadId: activeConversationId ?? undefined,
        threads: conversations
          .filter((c) => !c.is_archived)
          .map((c) => ({
            status: "regular" as const,
            id: c.id,
            title: c.title,
          })),
        archivedThreads: conversations
          .filter((c) => c.is_archived)
          .map((c) => ({
            status: "archived" as const,
            id: c.id,
            title: c.title,
          })),
        onSwitchToNewThread: () => {
          setActiveConversationId(null);
          setMessages([]);
          setError(null);
        },
        onSwitchToThread: (threadId: string) => {
          setActiveConversationId(threadId);
          setError(null);
        },
        onRename: async (threadId: string, newTitle: string) => {
          await renameConversation(threadId, newTitle);
          await refreshConversations();
        },
        onArchive: async (threadId: string) => {
          await archiveConversation(threadId);
          await refreshConversations();
          if (activeConversationId === threadId) {
            setActiveConversationId(null);
            setMessages([]);
          }
        },
        onUnarchive: async (threadId: string) => {
          await unarchiveConversation(threadId);
          await refreshConversations();
        },
        onDelete: async (threadId: string) => {
          await deleteConversation(threadId);
          await refreshConversations();
          if (activeConversationId === threadId) {
            setActiveConversationId(null);
            setMessages([]);
          }
        },
      },
    },
  });

  // Conversation management handlers
  const handleNewConversation = useCallback(() => {
    setActiveConversationId(null);
    setMessages([]);
    setError(null);
    setContextReferences([]);
    setAttachments([]);
  }, []);

  const handleRename = useCallback(
    async (id: string, title: string) => {
      await renameConversation(id, title);
      await refreshConversations();
    },
    [refreshConversations]
  );

  const handleArchive = useCallback(
    async (id: string) => {
      await archiveConversation(id);
      await refreshConversations();
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setMessages([]);
      }
    },
    [activeConversationId, refreshConversations]
  );

  const handleUnarchive = useCallback(
    async (id: string) => {
      await unarchiveConversation(id);
      await refreshConversations();
    },
    [refreshConversations]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      await deleteConversation(id);
      await refreshConversations();
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setMessages([]);
      }
    },
    [activeConversationId, refreshConversations]
  );

  const handleShare = useCallback(async (id: string) => {
    const result = await shareConversation(id);
    if (result.success && result.shareToken) {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, share_token: result.shareToken } : c
        )
      );
      return result.shareToken;
    }
    return null;
  }, []);

  const handleUnshare = useCallback(
    async (id: string) => {
      await unshareConversation(id);
      await refreshConversations();
    },
    [refreshConversations]
  );

  // Context references
  const addContextReference = useCallback((ref: ContextReference) => {
    setContextReferences((prev) => {
      if (prev.some((r) => r.id === ref.id)) return prev;
      return [...prev, ref];
    });
  }, []);

  const removeContextReference = useCallback((id: string) => {
    setContextReferences((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const clearContextReferences = useCallback(() => {
    setContextReferences([]);
  }, []);

  // Attachments
  const addAttachment = useCallback((attachment: ChatAttachment) => {
    setAttachments((prev) => [...prev, attachment]);
  }, []);

  const removeAttachment = useCallback((index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearAttachments = useCallback(() => {
    setAttachments([]);
  }, []);

  const contextValue = useMemo(
    () => ({
      activeProfile,
      conversations,
      activeConversationId,
      isLoadingConversations,
      error,
      contextReferences,
      attachments,
      setActiveConversationId,
      handleNewConversation,
      handleRename,
      handleArchive,
      handleUnarchive,
      handleDelete,
      handleShare,
      handleUnshare,
      addContextReference,
      removeContextReference,
      clearContextReferences,
      addAttachment,
      removeAttachment,
      clearAttachments,
      refreshConversations,
    }),
    [
      activeProfile,
      conversations,
      activeConversationId,
      isLoadingConversations,
      error,
      contextReferences,
      attachments,
      handleNewConversation,
      handleRename,
      handleArchive,
      handleUnarchive,
      handleDelete,
      handleShare,
      handleUnshare,
      addContextReference,
      removeContextReference,
      clearContextReferences,
      addAttachment,
      removeAttachment,
      clearAttachments,
      refreshConversations,
    ]
  );

  return (
    <ChatContext.Provider value={contextValue}>
      <AssistantRuntimeProvider runtime={runtime}>
        {children}
      </AssistantRuntimeProvider>
    </ChatContext.Provider>
  );
}
