"use client";

import { useRef, useState, useCallback, useEffect, type FC } from "react";
import { ComposerPrimitive, useComposerRuntime } from "@assistant-ui/react";
import {
  IconSend2,
  IconPaperclip,
  IconX,
  IconFolder,
  IconPill,
  IconRadioactive,
  IconMicrophone2,
  IconAt,
  IconHeadphones,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { Badge } from "@workspace/ui/components/badge";
import { useLocale } from "@/components/providers/locale-provider";
import { useChatContext, type ContextReference } from "./chat-provider";
import { VoiceChatOverlay } from "./voice-chat-overlay";
import { MentionPopup } from "./mention-popup";

// ── Context reference icon by type ─────────────────────────────────────

function getReferenceIcon(type: string) {
  switch (type) {
    case "document": return <IconFolder className="h-3 w-3" />;
    case "medication": return <IconPill className="h-3 w-3" />;
    case "imaging": return <IconRadioactive className="h-3 w-3" />;
    case "voice_note": return <IconMicrophone2 className="h-3 w-3" />;
    default: return <IconFolder className="h-3 w-3" />;
  }
}

// ── Chat Composer ──────────────────────────────────────────────────────

export const ChatComposer: FC = () => {
  const { t } = useLocale();
  const {
    contextReferences,
    removeContextReference,
    addContextReference,
    attachments,
    addAttachment,
    removeAttachment,
    activeProfile,
    subscriptionTier,
  } = useChatContext();

  const isFreeTier = subscriptionTier === 'free';

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [hasText, setHasText] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const composerRuntime = useComposerRuntime();

  // Subscribe to composer text changes (covers both typing AND programmatic setText from suggestions)
  useEffect(() => {
    const unsub = composerRuntime.subscribe(() => {
      const text = composerRuntime.getState().text;
      setHasText(!!text.trim());
    });
    return unsub;
  }, [composerRuntime]);

  // Handle @ detection
  const handleInputChange = useCallback(() => {
    const textarea = inputRef.current;
    if (!textarea) return;
    const value = textarea.value;
    const cursorPos = textarea.selectionStart;
    const textBeforeCursor = value.slice(0, cursorPos);
    const lastAtIndex = textBeforeCursor.lastIndexOf("@");
    if (lastAtIndex >= 0) {
      const charBeforeAt = lastAtIndex > 0 ? textBeforeCursor[lastAtIndex - 1] : " ";
      if (lastAtIndex === 0 || /\s/.test(charBeforeAt!)) {
        const query = textBeforeCursor.slice(lastAtIndex + 1);
        if (!query.includes(" ") || query.length < 20) {
          setMentionQuery(query);
          setShowMentions(true);
          return;
        }
      }
    }
    setShowMentions(false);
    // Track if input has text for send/voice toggle
    const el = inputRef.current;
    if (el) setHasText(!!el.value.trim());
  }, []);

  // Handle mention selection
  const handleMentionSelect = useCallback(
    (ref: ContextReference) => {
      addContextReference(ref);
      setShowMentions(false);
      const textarea = inputRef.current;
      if (textarea) {
        const value = textarea.value;
        const cursorPos = textarea.selectionStart;
        const textBeforeCursor = value.slice(0, cursorPos);
        const lastAtIndex = textBeforeCursor.lastIndexOf("@");
        if (lastAtIndex >= 0) {
          const newValue = value.slice(0, lastAtIndex) + value.slice(cursorPos);
          composerRuntime.setText(newValue);
        }
        textarea.focus();
      }
    },
    [addContextReference, composerRuntime]
  );

  // Handle file attachment
  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files) return;
      Array.from(files).forEach((file) => {
        const preview = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
        addAttachment({ file, preview });
      });
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [addAttachment]
  );

  useEffect(() => {
    return () => {
      for (const att of attachments) {
        if (att.preview) URL.revokeObjectURL(att.preview);
      }
    };
  }, [attachments]);

  const handleRemoveAttachment = useCallback(
    (index: number) => {
      const att = attachments[index];
      if (att?.preview) URL.revokeObjectURL(att.preview);
      removeAttachment(index);
    },
    [attachments, removeAttachment]
  );

  // Expose drop handler for ChatThread drag-drop
  const handleFileDrop = useCallback(
    (files: FileList) => {
      Array.from(files).forEach((file) => {
        if (file.type.startsWith("image/") || file.type === "application/pdf" || file.type.includes("word")) {
          const preview = file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined;
          addAttachment({ file, preview });
        }
      });
    },
    [addAttachment]
  );

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__chatComposerDropFiles = handleFileDrop;
    return () => { delete (window as any).__chatComposerDropFiles; }; // eslint-disable-line @typescript-eslint/no-explicit-any
  }, [handleFileDrop]);

  const hasExtras = contextReferences.length > 0 || attachments.length > 0;

  // Free tier: show upgrade prompt instead of composer
  if (isFreeTier) {
    return (
      <div className="border-t bg-background px-4 py-3">
        <div className="mx-auto max-w-3xl">
          <div className="flex items-center justify-center gap-3 rounded-xl border border-dashed border-muted-foreground/30 bg-muted/30 px-4 py-4">
            <IconHeadphones className="h-5 w-5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {t("aiAssistant.chat.upgradeRequired")}
            </p>
            <a
              href="/dashboard/settings/billing"
              className="shrink-0 rounded-full bg-foreground px-4 py-1.5 text-xs font-medium text-background hover:opacity-90 transition-opacity"
            >
              {t("aiAssistant.chat.upgradePlan")}
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="border-t bg-background px-4 py-3">
      <div className="mx-auto max-w-3xl space-y-2">
        {/* Context references and attachment badges */}
        {hasExtras && (
          <div className="flex flex-wrap gap-1.5">
            {contextReferences.map((ref) => (
              <Badge key={ref.id} variant="secondary" className="gap-1 pe-1 text-xs">
                {getReferenceIcon(ref.type)}
                <span className="max-w-[120px] truncate">{ref.title}</span>
                <button onClick={() => removeContextReference(ref.id)} className="ms-0.5 rounded-full p-0.5 hover:bg-muted-foreground/20">
                  <IconX className="h-3 w-3" />
                </button>
              </Badge>
            ))}
            {attachments.map((att, i) => (
              <Badge key={i} variant="outline" className="gap-1 pe-1 text-xs">
                <IconPaperclip className="h-3 w-3" />
                <span className="max-w-[120px] truncate">{att.file.name}</span>
                <button onClick={() => handleRemoveAttachment(i)} className="ms-0.5 rounded-full p-0.5 hover:bg-muted-foreground/20">
                  <IconX className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}

        {/* Pill-shaped input area */}
        <ComposerPrimitive.Root
          className="relative"
          onSubmit={() => {
            let current = composerRuntime.getState().text;
            if (attachments.length > 0) {
              const names = attachments.map((a) => a.file.name).join(', ');
              current = current.trim() || 'What can you see in this?';
              current = `[Attached: ${names}]\n${current}`;
            }
            if (contextReferences.length > 0) {
              const refLabels = contextReferences.map((r) => `@${r.title}`).join(', ');
              if (!current.trim()) current = 'Tell me about this';
              current = `[Referencing: ${refLabels}]\n${current}`;
            }
            if (current !== composerRuntime.getState().text) {
              composerRuntime.setText(current);
            }
          }}
        >
          {/* Mention popup — outside pill to avoid overflow clip */}
          <div className="relative flex-1">
            {showMentions && (
              <div className="absolute bottom-full start-0 mb-1 z-50">
                <MentionPopup
                  query={mentionQuery}
                  profileId={activeProfile.id}
                  onSelect={handleMentionSelect}
                  onClose={() => setShowMentions(false)}
                />
              </div>
            )}

            {/* Pill container */}
            <div className="flex items-center rounded-2xl border border-input bg-background">
              {/* Left: Attach button */}
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="shrink-0 rounded-full p-2.5 text-muted-foreground hover:text-foreground"
                    >
                      <IconPaperclip className="h-5 w-5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{t("aiAssistant.chat.attachFile")}</TooltipContent>
                </Tooltip>
              </TooltipProvider>

            {/* Input */}
            <ComposerPrimitive.Input
              ref={inputRef}
              placeholder={t("aiAssistant.chat.placeholder")}
              className="flex-1 min-h-[40px] max-h-[160px] resize-none bg-transparent py-2.5 px-1 text-sm placeholder:text-muted-foreground focus:outline-none"
              rows={1}
              onInput={handleInputChange}
              onKeyDown={(e) => {
                if (showMentions) {
                  if (e.key === "Enter") e.preventDefault();
                  else if (e.key === "Escape") { e.preventDefault(); setShowMentions(false); }
                }
              }}
            />

            {/* Right: Voice (when empty + Family tier) or Send (when has text/extras OR non-Family).
                Voice speech-to-speech is Family-only. The server enforces this in
                /api/chat/voice-token (returns 403 UPGRADE_REQUIRED for non-Family),
                so hiding the button here is just UX — non-Family users see the
                normal Send button instead. */}
            {hasText || hasExtras || subscriptionTier !== 'family' ? (
              hasExtras && !hasText ? (
                <button
                  type="button"
                  className="shrink-0 rounded-full p-2 me-1 bg-foreground text-background hover:bg-foreground/90 transition-colors"
                  onClick={() => {
                    if (contextReferences.length > 0) {
                      const refLabels = contextReferences.map((r) => `@${r.title}`).join(', ');
                      composerRuntime.setText(`[Referencing: ${refLabels}]\nTell me about this`);
                    } else if (attachments.length > 0) {
                      const names = attachments.map((a) => a.file.name).join(', ');
                      composerRuntime.setText(`[Attached: ${names}]\nWhat can you see in this?`);
                    }
                    setTimeout(() => composerRuntime.send(), 50);
                  }}
                >
                  <IconSend2 className="h-4 w-4 rtl:-scale-x-100" />
                </button>
              ) : (
                <ComposerPrimitive.Send asChild>
                  <button className="shrink-0 rounded-full p-2 me-1 bg-foreground text-background hover:bg-foreground/90 transition-colors">
                    <IconSend2 className="h-4 w-4 rtl:-scale-x-100" />
                  </button>
                </ComposerPrimitive.Send>
              )
            ) : (
              <VoiceChatOverlay />
            )}
            </div>
          </div>

          {/* Hidden file input */}
          <input ref={fileInputRef} type="file" multiple accept="image/*,.pdf,.doc,.docx" className="hidden" onChange={handleFileSelect} />
        </ComposerPrimitive.Root>

        {/* @ mention button below */}
        <div className="flex items-center gap-1 px-1">
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => { setShowMentions(true); setMentionQuery(""); inputRef.current?.focus(); }}
                  className="rounded-full p-1 text-muted-foreground hover:text-foreground hover:bg-muted text-xs flex items-center gap-1"
                >
                  <IconAt className="h-3.5 w-3.5" />
                  <span className="text-[10px]">{t("aiAssistant.chat.mentionRecords")}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent>{t("aiAssistant.chat.mentionRecords")}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
    </div>
  );
};
