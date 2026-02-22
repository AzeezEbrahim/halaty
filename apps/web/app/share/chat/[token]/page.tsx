import { notFound } from "next/navigation";
import { createServerClient } from "@workspace/supabase/server";
import { IconMessageChatbot, IconFileDescription } from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";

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

export default async function SharedChatPage({ params }: PageProps) {
  const { token } = await params;

  const supabase = await createServerClient();

  // Load conversation by share token
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: conversation, error: convError } = await (supabase as any)
    .from("conversations")
    .select("id, title, created_at, shared_at")
    .eq("share_token", token)
    .single();

  if (convError || !conversation) {
    notFound();
  }

  // Load messages for the conversation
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
    <html lang="en" dir="ltr" data-force-ltr>
      <body className="bg-background text-foreground">
        <div className="mx-auto max-w-3xl px-4 py-8">
          {/* Header */}
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <IconMessageChatbot className="h-6 w-6 text-primary" />
            </div>
            <h1 className="text-xl font-semibold">{conversation.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Shared conversation &middot;{" "}
              {new Date(conversation.created_at).toLocaleDateString()}
            </p>
          </div>

          {/* Messages */}
          <div className="space-y-6">
            {chatMessages.map((msg) => (
              <SharedMessage key={msg.id} message={msg} />
            ))}
          </div>

          {/* Footer */}
          <div className="mt-12 border-t pt-6 text-center">
            <p className="text-xs text-muted-foreground">
              Shared from Halaty Health Assistant
            </p>
          </div>
        </div>
      </body>
    </html>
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
        className={`flex flex-col gap-2 max-w-[85%] ${isUser ? "items-end" : ""}`}
      >
        <div
          className={`rounded-lg px-4 py-3 text-sm whitespace-pre-wrap ${
            isUser ? "bg-foreground text-background" : "bg-muted"
          }`}
        >
          {message.content}
        </div>
        {message.sources && message.sources.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              Sources
            </p>
            <div className="flex flex-wrap gap-1.5">
              {message.sources.map((source, i) => (
                <Badge
                  key={i}
                  variant="secondary"
                  className="text-xs font-normal"
                >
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
