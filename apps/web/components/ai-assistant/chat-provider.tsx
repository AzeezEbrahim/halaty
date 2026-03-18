"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AssistantRuntimeProvider } from "@assistant-ui/react";
import {
  useChatRuntime,
  AssistantChatTransport,
} from "@assistant-ui/react-ai-sdk";
import {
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
  avatarUrl?: string | null;
  avatarColor?: string | null;
  email?: string | null;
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
  subscriptionTier: string;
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

// ── Provider ───────────────────────────────────────────────────────────

export function ChatProvider({
  activeProfile,
  subscriptionTier = 'free',
  children,
}: {
  activeProfile: ActiveProfile;
  subscriptionTier?: string;
  children: ReactNode;
}) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [isLoadingConversations, setIsLoadingConversations] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contextReferences, setContextReferences] = useState<
    ContextReference[]
  >([]);
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);

  // Refs for stable closure access in transport callbacks
  const contextRefsRef = useRef(contextReferences);
  contextRefsRef.current = contextReferences;
  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  const conversationIdRef = useRef(activeConversationId);
  conversationIdRef.current = activeConversationId;
  const setActiveConvRef = useRef(setActiveConversationId);
  setActiveConvRef.current = setActiveConversationId;

  // ── Load conversations ─────────────────────────────────────────────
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

  // ── Conversation management handlers ───────────────────────────────
  const handleNewConversation = useCallback(() => {
    setActiveConversationId(null);
    setError(null);
    setContextReferences([]);
    setAttachments([]);
    // The key={activeConversationId} on ChatRuntimeWrapper will remount the runtime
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

  // ── Context references ─────────────────────────────────────────────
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

  // ── Attachments ────────────────────────────────────────────────────
  const addAttachment = useCallback((attachment: ChatAttachment) => {
    setAttachments((prev) => [...prev, attachment]);
  }, []);

  const removeAttachment = useCallback((index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearAttachments = useCallback(() => {
    setAttachments([]);
  }, []);

  // ── Context value ──────────────────────────────────────────────────
  const contextValue = useMemo(
    () => ({
      activeProfile,
      subscriptionTier,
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

  // Pre-load messages for the active conversation before mounting runtime
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [preloadedMessages, setPreloadedMessages] = useState<any[]>([]);
  const [runtimeKey, setRuntimeKey] = useState(0);

  useEffect(() => {
    if (!activeConversationId) {
      setPreloadedMessages([]);
      setRuntimeKey((k) => k + 1);
      return;
    }

    getConversationMessages(activeConversationId).then((result) => {
      if (result.success && result.messages) {
        setPreloadedMessages(
          result.messages.map((m) => ({
            id: m.id,
            role: m.role as "user" | "assistant",
            parts: [{ type: "text" as const, text: m.content }],
          }))
        );
      } else {
        setPreloadedMessages([]);
      }
      setRuntimeKey((k) => k + 1); // Force remount with loaded messages
    });
  }, [activeConversationId]);

  return (
    <ChatContext.Provider value={contextValue}>
      <ChatRuntimeWrapper
        key={runtimeKey}
        activeProfile={activeProfile}
        activeConversationId={activeConversationId}
        preloadedMessages={preloadedMessages}
        contextRefsRef={contextRefsRef}
        attachmentsRef={attachmentsRef}
        conversationIdRef={conversationIdRef}
        setActiveConvRef={setActiveConvRef}
        setContextReferences={setContextReferences}
        setAttachments={setAttachments}
        setError={setError}
        refreshConversations={refreshConversations}
      >
        {children}
      </ChatRuntimeWrapper>
    </ChatContext.Provider>
  );
}

// ── Runtime Wrapper (keyed by conversationId for clean remount) ──────

function ChatRuntimeWrapper({
  activeProfile,
  preloadedMessages,
  contextRefsRef,
  attachmentsRef,
  conversationIdRef,
  setActiveConvRef,
  setContextReferences,
  setAttachments,
  setError,
  refreshConversations,
  children,
}: {
  activeProfile: ActiveProfile;
  activeConversationId: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  preloadedMessages: any[];
  contextRefsRef: React.MutableRefObject<ContextReference[]>;
  attachmentsRef: React.MutableRefObject<ChatAttachment[]>;
  conversationIdRef: React.MutableRefObject<string | null>;
  setActiveConvRef: React.MutableRefObject<(id: string | null) => void>;
  setContextReferences: (refs: ContextReference[]) => void;
  setAttachments: (atts: ChatAttachment[]) => void;
  setError: (err: string | null) => void;
  refreshConversations: () => Promise<void>;
  children: ReactNode;
}) {
  const transport = useMemo(
    () =>
      new AssistantChatTransport({
        api: "/api/chat",
        body: () => ({
          profileId: activeProfile.id,
          conversationId: conversationIdRef.current,
          contextReferences:
            contextRefsRef.current.length > 0
              ? contextRefsRef.current
              : undefined,
        }),
        fetch: async (input, init) => {
          // Inject base64 attachments into the request body
          if (attachmentsRef.current.length > 0 && init?.body) {
            try {
              // Read body — could be string or ReadableStream
              let bodyStr: string;
              if (typeof init.body === 'string') {
                bodyStr = init.body;
              } else if (init.body instanceof ReadableStream) {
                const reader = init.body.getReader();
                const chunks: Uint8Array[] = [];
                let done = false;
                while (!done) {
                  const result = await reader.read();
                  done = result.done;
                  if (result.value) chunks.push(result.value);
                }
                bodyStr = new TextDecoder().decode(new Uint8Array(chunks.reduce((acc, c) => [...acc, ...c], [] as number[])));
              } else {
                bodyStr = String(init.body);
              }

              const bodyJson = JSON.parse(bodyStr);
              const fileData: Array<{ name: string; type: string; data: string }> = [];
              for (const att of attachmentsRef.current) {
                const buffer = await att.file.arrayBuffer();
                const bytes = new Uint8Array(buffer);
                let binary = '';
                for (let i = 0; i < bytes.length; i++) {
                  binary += String.fromCharCode(bytes[i]!);
                }
                const base64 = btoa(binary);
                fileData.push({
                  name: att.file.name,
                  type: att.file.type,
                  data: base64,
                });
              }
              bodyJson.attachments = fileData;
              init = { ...init, body: JSON.stringify(bodyJson) };
            } catch (e) {
              console.error('[chat] attachment injection failed:', e);
            }
          }

          // Clear context refs and attachments after body is captured
          setTimeout(() => {
            setContextReferences([]);
            setAttachments([]);
          }, 0);

          const res = await fetch(input, init);
          const convId = res.headers.get("X-Conversation-Id");
          if (convId && !conversationIdRef.current) {
            setActiveConvRef.current(convId);
          }
          return res;
        },
      }),
    [activeProfile.id, contextRefsRef, conversationIdRef, setActiveConvRef]
  );

  const runtime = useChatRuntime({
    transport,
    messages: preloadedMessages.length > 0 ? preloadedMessages : undefined,
    onFinish: () => {
      setContextReferences([]);
      setAttachments([]);
      refreshConversations();
    },
    onError: (err) => {
      setError(err.message || "Failed to send message");
    },
  });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      {children}
    </AssistantRuntimeProvider>
  );
}
