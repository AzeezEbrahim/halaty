"use client";

import { type FC } from "react";
import {
  MessagePrimitive,
  useMessage,
} from "@assistant-ui/react";
import { MarkdownTextPrimitive } from "@assistant-ui/react-markdown";
import remarkGfm from "remark-gfm";
import {
  IconMessageChatbot,
  IconFolder,
  IconPaperclip,
  IconPill,
  IconRadioactive,
  IconTestPipe,
  IconMicrophone,
} from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { useLocale } from "@/components/providers/locale-provider";
import { useChatContext, type ChatSource, type ContextReference } from "./chat-provider";
import { getAvatarUrl } from "@/lib/utils/avatar";

// ── Markdown text renderer ─────────────────────────────────────────────

const MarkdownText: FC = () => {
  return (
    <MarkdownTextPrimitive
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <p className="mb-3 last:mb-0 leading-relaxed">{children}</p>,
        ul: ({ children }) => (
          <ul className="mb-3 list-disc ps-5 last:mb-0 space-y-1">{children}</ul>
        ),
        ol: ({ children }) => (
          <ol className="mb-3 list-decimal ps-5 last:mb-0 space-y-1">{children}</ol>
        ),
        li: ({ children }) => <li className="leading-relaxed">{children}</li>,
        strong: ({ children }) => (
          <strong className="font-semibold text-foreground">{children}</strong>
        ),
        em: ({ children }) => <em className="italic">{children}</em>,
        code: ({ children }) => (
          <code className="rounded bg-muted-foreground/10 px-1.5 py-0.5 font-mono text-xs">
            {children}
          </code>
        ),
        pre: ({ children }) => (
          <pre className="my-3 overflow-x-auto rounded-lg bg-muted-foreground/10 p-4 text-sm font-mono">
            {children}
          </pre>
        ),
        h1: ({ children }) => (
          <h1 className="mb-3 mt-5 text-lg font-bold first:mt-0">
            {children}
          </h1>
        ),
        h2: ({ children }) => (
          <h2 className="mb-2 mt-4 text-base font-bold first:mt-0">
            {children}
          </h2>
        ),
        h3: ({ children }) => (
          <h3 className="mb-2 mt-3 text-sm font-bold first:mt-0">
            {children}
          </h3>
        ),
        a: ({ href, children }) => (
          <a
            href={href}
            className="text-primary font-medium underline underline-offset-2 hover:text-primary/80"
            target="_blank"
            rel="noopener noreferrer"
          >
            {children}
          </a>
        ),
        blockquote: ({ children }) => (
          <blockquote className="my-3 border-s-4 border-primary/30 ps-4 italic text-muted-foreground">
            {children}
          </blockquote>
        ),
        hr: () => <hr className="my-4 border-border" />,
        table: ({ children }) => (
          <div className="my-3 overflow-x-auto rounded-lg border">
            <table className="min-w-full text-sm">
              {children}
            </table>
          </div>
        ),
        thead: ({ children }) => (
          <thead className="bg-muted/50 text-muted-foreground">
            {children}
          </thead>
        ),
        tbody: ({ children }) => <tbody>{children}</tbody>,
        tr: ({ children }) => (
          <tr className="border-b last:border-0">{children}</tr>
        ),
        th: ({ children }) => (
          <th className="px-3 py-2 text-start font-semibold text-xs uppercase tracking-wider">
            {children}
          </th>
        ),
        td: ({ children }) => (
          <td className="px-3 py-2">{children}</td>
        ),
      }}
    />
  );
};

// ── Context Reference Icon ──────────────────────────────────────────────

function getReferenceIcon(type: string) {
  switch (type) {
    case "document": return <IconFolder className="h-3 w-3" />;
    case "medication": return <IconPill className="h-3 w-3" />;
    case "imaging": return <IconRadioactive className="h-3 w-3" />;
    case "lab_result": return <IconTestPipe className="h-3 w-3" />;
    case "voice_note": return <IconMicrophone className="h-3 w-3" />;
    default: return <IconFolder className="h-3 w-3" />;
  }
}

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
          <a
            key={i}
            href={source.document_id ? `/dashboard/documents?id=${source.document_id}` : '#'}
            className="inline-flex"
          >
            <Badge variant="secondary" className="text-xs font-normal hover:bg-accent cursor-pointer">
              <IconFolder className="me-1 h-3 w-3" />
              {source.document_title || 'Document'}
              {source.page != null && ` p.${source.page}`}
            </Badge>
          </a>
        ))}
      </div>
    </div>
  );
}

// ── Sources from message metadata ──────────────────────────────────────

const AssistantSources: FC = () => {
  const message = useMessage();
  const sources = (
    message?.metadata?.custom as { sources?: ChatSource[] } | undefined
  )?.sources;

  if (!sources?.length) return null;
  return <SourceCitations sources={sources} />;
};

// ── Tool Call Fallback ──────────────────────────────────────────────────

const ToolCallFallback: FC = () => {
  return null;
};

// ── User Avatar ─────────────────────────────────────────────────────────

const UserAvatar: FC = () => {
  const { activeProfile } = useChatContext();
  // Use email as seed to match the sidebar avatar (nav-user.tsx)
  const seed = activeProfile.email || `${activeProfile.firstName} ${activeProfile.lastName}`.trim();
  const avatarSrc = getAvatarUrl(activeProfile.avatarUrl, seed);

  return (
    <img
      src={avatarSrc}
      alt={activeProfile.firstName}
      className="h-8 w-8 shrink-0 rounded-full object-cover bg-muted"
    />
  );
};

// ── RTL detection ───────────────────────────────────────────────────────

function detectDir(text: string): 'rtl' | 'ltr' {
  // Check first 100 chars for Arabic/Hebrew script
  const sample = text.slice(0, 100);
  const rtlChars = (sample.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]/g) || []).length;
  const ltrChars = (sample.match(/[a-zA-Z]/g) || []).length;
  return rtlChars > ltrChars ? 'rtl' : 'ltr';
}

// ── User Message ───────────────────────────────────────────────────────

export const UserMessage: FC = () => {
  const message = useMessage();

  // Parse [Referencing: @name1, @name2] and [Attached: file1, file2] from message text
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rawText = (message as any)?.content?.find((p: any) => p.type === 'text')?.text ?? '';
  const refMatch = rawText.match(/^\[Referencing:\s*(.+?)\]\n?/);
  const attMatch = rawText.match(/^\[Attached:\s*(.+?)\]\n?/);
  const refNames = refMatch
    ? refMatch[1]!.split(',').map((s: string) => s.trim().replace(/^@/, ''))
    : [];
  const attNames = attMatch
    ? attMatch[1]!.split(',').map((s: string) => s.trim())
    : [];
  // Strip all prefix tags from display text
  let displayText = rawText;
  if (refMatch) displayText = displayText.slice(refMatch[0].length);
  if (attMatch) displayText = displayText.slice(attMatch[0].length);
  displayText = displayText.trim();
  const userDir = detectDir(displayText || rawText);

  return (
    <MessagePrimitive.Root className="flex items-start gap-3 flex-row-reverse">
      <UserAvatar />
      <div className="flex flex-col gap-1.5 max-w-[85%] items-end">
        {/* Context references badges */}
        {(refNames.length > 0 || attNames.length > 0) && (
          <div className="flex flex-wrap gap-1 justify-end">
            {refNames.map((name: string, i: number) => (
              <Badge key={`ref-${i}`} variant="outline" className="text-[10px] gap-1 px-1.5 py-0">
                <IconFolder className="h-3 w-3" />
                <span className="max-w-[100px] truncate">{name}</span>
              </Badge>
            ))}
            {attNames.map((name: string, i: number) => (
              <Badge key={`att-${i}`} variant="secondary" className="text-[10px] gap-1 px-1.5 py-0">
                <IconPaperclip className="h-3 w-3" />
                <span className="max-w-[100px] truncate">{name}</span>
              </Badge>
            ))}
          </div>
        )}
        <div className="rounded-lg px-4 py-3 text-sm bg-foreground text-background whitespace-pre-wrap" dir={userDir}>
          {displayText || <MessagePrimitive.Content />}
        </div>
      </div>
    </MessagePrimitive.Root>
  );
};

// ── Assistant Message ──────────────────────────────────────────────────

export const AssistantMessage: FC = () => {
  const message = useMessage();
  const hasContent = message?.content?.some(
    (p) => (p.type === 'text' && p.text?.trim()) || p.type === 'tool-call'
  );

  if (!hasContent) return null;

  // Detect direction from text content
  const textContent = message?.content?.find((p) => p.type === 'text')?.text ?? '';
  const dir = detectDir(textContent);

  return (
    <MessagePrimitive.Root className={`flex items-start gap-3 ${dir === 'rtl' ? 'flex-row-reverse' : ''}`}>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
        <IconMessageChatbot className="h-4 w-4 text-primary" />
      </div>
      <div className={`flex flex-col gap-2 max-w-[85%] min-w-0 ${dir === 'rtl' ? 'items-end' : ''}`}>
        <div className="rounded-lg px-4 py-3 text-sm bg-muted prose prose-sm dark:prose-invert max-w-none" dir={dir}>
          <MessagePrimitive.Content
            components={{
              Text: MarkdownText,
              tools: {
                Fallback: ToolCallFallback,
              },
            }}
          />
        </div>
        <AssistantSources />
      </div>
    </MessagePrimitive.Root>
  );
};
