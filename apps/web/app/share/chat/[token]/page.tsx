import { notFound } from "next/navigation";
import { createServerClient } from "@workspace/supabase/server";
import { IconMessageChatbot, IconFolder } from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface ChatSource {
  document_id: string;
  document_title: string;
  page: number | null;
  relevance_score: number;
  excerpt: string;
}

interface Message {
  id: string;
  role: string;
  content: string;
  sources: ChatSource[];
  created_at: string;
}

interface PageProps {
  params: Promise<{ token: string }>;
}

export const metadata = {
  title: "Shared Chat | Halaty",
  description: "View a shared AI chat about a medical record",
  robots: { index: false, follow: false },
};

export default async function SharedChatPage({ params }: PageProps) {
  const { token } = await params;

  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: conversation, error: convError } = await (supabase as any)
    .from("conversations")
    .select("id, title, created_at, shared_at")
    .eq("share_token", token)
    .single();

  if (convError || !conversation) {
    notFound();
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: messages, error: msgError } = await (supabase as any)
    .from("chat_messages")
    .select("id, role, content, sources, created_at")
    .eq("conversation_id", conversation.id)
    .order("created_at", { ascending: true });

  if (msgError) {
    notFound();
  }

  const chatMessages = (messages as Message[]) ?? [];

  return (
    <div className="min-h-screen bg-background">
      {/* Header bar */}
      <header className="border-b bg-background/95 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-3xl flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <img
              src="/logo-white-en.svg"
              alt="Halaty"
              height={24}
              className="hidden dark:block h-6 w-auto"
            />
            <img
              src="/logo-black-en.svg"
              alt="Halaty"
              height={24}
              className="dark:hidden h-6 w-auto"
            />
          </div>
          <span className="text-xs text-muted-foreground">
            Shared Conversation
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-8">
        {/* Title */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <IconMessageChatbot className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">{conversation.title}</h1>
              <p className="text-xs text-muted-foreground">
                {new Date(conversation.created_at).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </p>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="space-y-6">
          {chatMessages.map((msg) => (
            <SharedMessage key={msg.id} message={msg} />
          ))}
        </div>

        {/* Footer */}
        <div className="mt-16 border-t pt-6 text-center space-y-2">
          <img
            src="/logo-white-en.svg"
            alt="Halaty"
            height={20}
            className="hidden dark:inline-block h-5 w-auto opacity-40"
          />
          <img
            src="/logo-black-en.svg"
            alt="Halaty"
            height={20}
            className="dark:hidden inline-block h-5 w-auto opacity-40"
          />
          <p className="text-xs text-muted-foreground">
            Shared from Halaty Health Assistant
          </p>
        </div>
      </div>
    </div>
  );
}

function SharedMessage({ message }: { message: Message }) {
  const isUser = message.role === "user";

  return (
    <div
      className={`flex items-start gap-3 ${isUser ? "flex-row-reverse" : ""}`}
    >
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
      <div
        className={`flex flex-col gap-2 max-w-[85%] min-w-0 ${isUser ? "items-end" : ""}`}
      >
        <div
          className={`rounded-lg px-4 py-3 text-sm ${
            isUser
              ? "bg-foreground text-background whitespace-pre-wrap"
              : "bg-muted prose prose-sm dark:prose-invert max-w-none"
          }`}
        >
          {isUser ? (
            message.content
          ) : (
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {message.content}
            </ReactMarkdown>
          )}
        </div>
        {message.sources && message.sources.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Sources</p>
            <div className="flex flex-wrap gap-1.5">
              {message.sources.map((source, i) => (
                <Badge key={i} variant="secondary" className="text-xs font-normal">
                  <IconFolder className="me-1 h-3 w-3" />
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
