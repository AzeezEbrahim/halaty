"use client";

import { type FC } from "react";
import {
  MessagePrimitive,
  useMessage,
} from "@assistant-ui/react";
import { MarkdownTextPrimitive } from "@assistant-ui/react-markdown";
import { IconMessageChatbot, IconFileDescription } from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { useLocale } from "@/components/providers/locale-provider";
import type { ChatSource } from "./chat-provider";

// ── Markdown text renderer ─────────────────────────────────────────────

const MarkdownText: FC = () => {
  return (
    <MarkdownTextPrimitive
      components={{
        p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
        ul: ({ children }) => (
          <ul className="mb-2 list-disc ps-4 last:mb-0">{children}</ul>
        ),
        ol: ({ children }) => (
          <ol className="mb-2 list-decimal ps-4 last:mb-0">{children}</ol>
        ),
        li: ({ children }) => <li className="mb-1">{children}</li>,
        strong: ({ children }) => (
          <strong className="font-semibold">{children}</strong>
        ),
        code: ({ children }) => (
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
            {children}
          </code>
        ),
        pre: ({ children }) => (
          <pre className="my-2 overflow-x-auto rounded-md bg-muted p-3 text-sm">
            {children}
          </pre>
        ),
        h1: ({ children }) => (
          <h1 className="mb-2 mt-4 text-lg font-bold first:mt-0">
            {children}
          </h1>
        ),
        h2: ({ children }) => (
          <h2 className="mb-2 mt-3 text-base font-bold first:mt-0">
            {children}
          </h2>
        ),
        h3: ({ children }) => (
          <h3 className="mb-1 mt-2 text-sm font-bold first:mt-0">
            {children}
          </h3>
        ),
        a: ({ href, children }) => (
          <a
            href={href}
            className="text-primary underline underline-offset-2"
            target="_blank"
            rel="noopener noreferrer"
          >
            {children}
          </a>
        ),
        table: ({ children }) => (
          <div className="my-2 overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              {children}
            </table>
          </div>
        ),
        th: ({ children }) => (
          <th className="border-b px-3 py-1.5 text-start font-semibold">
            {children}
          </th>
        ),
        td: ({ children }) => (
          <td className="border-b px-3 py-1.5">{children}</td>
        ),
      }}
    />
  );
};

// ── Source Citations ────────────────────────────────────────────────────

function SourceCitations({ sources }: { sources: ChatSource[] }) {
  const { t } = useLocale();

  if (sources.length === 0) return null;

  return (
    <div className="mt-2 space-y-1">
      <p className="text-xs font-medium text-muted-foreground">
        {t("aiAssistant.chat.sources")}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {sources.map((source, i) => (
          <Badge key={i} variant="secondary" className="text-xs font-normal">
            <IconFileDescription className="me-1 h-3 w-3" />
            {source.document_title}
            {source.page != null && ` p.${source.page}`}
          </Badge>
        ))}
      </div>
    </div>
  );
}

// ── Sources component that reads from message metadata ──────────────

const AssistantSources: FC = () => {
  const message = useMessage();
  const sources = (
    message?.metadata?.custom as { sources?: ChatSource[] } | undefined
  )?.sources;

  if (!sources?.length) return null;
  return <SourceCitations sources={sources} />;
};

// ── User Message ───────────────────────────────────────────────────────

export const UserMessage: FC = () => {
  return (
    <MessagePrimitive.Root className="flex items-start gap-3 flex-row-reverse">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
        <span className="text-xs font-medium">U</span>
      </div>
      <div className="flex flex-col gap-2 max-w-[85%] items-end">
        <div className="rounded-lg px-4 py-3 text-sm bg-foreground text-background whitespace-pre-wrap">
          <MessagePrimitive.Content />
        </div>
      </div>
    </MessagePrimitive.Root>
  );
};

// ── Assistant Message ──────────────────────────────────────────────────

export const AssistantMessage: FC = () => {
  return (
    <MessagePrimitive.Root className="flex items-start gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
        <IconMessageChatbot className="h-4 w-4 text-primary" />
      </div>
      <div className="flex flex-col gap-2 max-w-[85%]">
        <div className="rounded-lg px-4 py-3 text-sm bg-muted">
          <MessagePrimitive.Content
            components={{ Text: MarkdownText }}
          />
        </div>
        <AssistantSources />
      </div>
    </MessagePrimitive.Root>
  );
};
