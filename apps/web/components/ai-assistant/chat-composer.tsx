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
  IconTestPipe,
  IconMicrophone2,
  IconAt,
  IconUpload,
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
    case "document":
      return <IconFolder className="h-3 w-3" />;
    case "medication":
      return <IconPill className="h-3 w-3" />;
    case "imaging":
      return <IconRadioactive className="h-3 w-3" />;
    case "lab_result":
      return <IconFolder className="h-3 w-3" />;
    case "voice_note":
      return <IconMicrophone2 className="h-3 w-3" />;
    default:
      return <IconFolder className="h-3 w-3" />;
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
  } = useChatContext();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const composerRuntime = useComposerRuntime();

  // Handle @ detection in input
  const handleInputChange = useCallback(() => {
    const textarea = inputRef.current;
    if (!textarea) return;

    const value = textarea.value;
    const cursorPos = textarea.selectionStart;
    const textBeforeCursor = value.slice(0, cursorPos);

    const lastAtIndex = textBeforeCursor.lastIndexOf("@");
    if (lastAtIndex >= 0) {
      const charBeforeAt =
        lastAtIndex > 0 ? textBeforeCursor[lastAtIndex - 1] : " ";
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
          const newValue =
            value.slice(0, lastAtIndex) + value.slice(cursorPos);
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
        const preview = file.type.startsWith("image/")
          ? URL.createObjectURL(file)
          : undefined;
        addAttachment({ file, preview });
      });

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    },
    [addAttachment]
  );

  // Revoke object URLs on unmount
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

  // Drag and drop — handled by parent (ChatThread) via DragDropOverlay
  const handleFileDrop = useCallback(
    (files: FileList) => {
      Array.from(files).forEach((file) => {
        if (file.type.startsWith("image/") || file.type === "application/pdf" || file.type.includes("word")) {
          const preview = file.type.startsWith("image/")
            ? URL.createObjectURL(file)
            : undefined;
          addAttachment({ file, preview });
        }
      });
    },
    [addAttachment]
  );

  // Expose handleFileDrop for parent drag-drop
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__chatComposerDropFiles = handleFileDrop;
    return () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (window as any).__chatComposerDropFiles;
    };
  }, [handleFileDrop]);

  const hasExtras = contextReferences.length > 0 || attachments.length > 0;

  return (
    <div className="border-t bg-background p-4">
      <div className="mx-auto max-w-3xl">
        {/* Context references and attachment previews */}
        {hasExtras && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {contextReferences.map((ref) => (
              <Badge
                key={ref.id}
                variant="secondary"
                className="gap-1 pe-1 text-xs"
              >
                {getReferenceIcon(ref.type)}
                <span className="max-w-[120px] truncate">{ref.title}</span>
                <button
                  onClick={() => removeContextReference(ref.id)}
                  className="ms-0.5 rounded-full p-0.5 hover:bg-muted-foreground/20"
                >
                  <IconX className="h-3 w-3" />
                </button>
              </Badge>
            ))}
            {attachments.map((att, i) => (
              <Badge key={i} variant="outline" className="gap-1 pe-1 text-xs">
                <IconPaperclip className="h-3 w-3" />
                <span className="max-w-[120px] truncate">
                  {att.file.name}
                </span>
                <button
                  onClick={() => handleRemoveAttachment(i)}
                  className="ms-0.5 rounded-full p-0.5 hover:bg-muted-foreground/20"
                >
                  <IconX className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        )}

        {/* Composer input area */}
        <ComposerPrimitive.Root
          className="relative flex flex-col gap-2"
          onSubmit={() => {
            if (contextReferences.length > 0) {
              const current = composerRuntime.getState().text;
              const refLabels = contextReferences.map((r) => `@${r.title}`).join(', ');
              const text = current.trim() || 'Tell me about this';
              composerRuntime.setText(`[Referencing: ${refLabels}]\n${text}`);
            }
            if (attachments.length > 0 && !composerRuntime.getState().text.trim() && contextReferences.length === 0) {
              const names = attachments.map((a) => a.file.name).join(', ');
              composerRuntime.setText(`[Attached: ${names}]\nWhat can you see in this?`);
            }
          }}
        >
          {/* Action buttons — ABOVE textarea */}
          <div className="flex items-center gap-1">
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMentions(true);
                      setMentionQuery("");
                    }}
                    className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <IconAt className="h-4 w-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {t("aiAssistant.chat.mentionRecords")}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <IconPaperclip className="h-4 w-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {t("aiAssistant.chat.attachFile")}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <span><VoiceChatOverlay /></span>
                </TooltipTrigger>
                <TooltipContent>
                  {t("aiAssistant.voice.startVoiceChat")}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          {/* Input + Send row */}
          <div className="flex items-end gap-2">
            <div className="relative flex-1">
              {/* Mention popup */}
              {showMentions && (
                <MentionPopup
                  query={mentionQuery}
                  profileId={activeProfile.id}
                  onSelect={handleMentionSelect}
                  onClose={() => setShowMentions(false)}
                />
              )}

              <ComposerPrimitive.Input
                ref={inputRef}
                placeholder={t("aiAssistant.chat.placeholder")}
                className="flex min-h-[44px] max-h-[160px] w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                rows={1}
                onInput={handleInputChange}
                onKeyDown={(e) => {
                  if (showMentions) {
                    if (e.key === "Enter") {
                      e.preventDefault();
                    } else if (e.key === "Escape") {
                      e.preventDefault();
                      setShowMentions(false);
                    }
                  }
                }}
              />
            </div>

            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.pdf,.doc,.docx"
              className="hidden"
              onChange={handleFileSelect}
            />

            {/* Send button */}
            {hasExtras && !composerRuntime.getState().text.trim() ? (
              <Button
                size="icon"
                className="shrink-0"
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
              </Button>
            ) : (
              <ComposerPrimitive.Send asChild>
                <Button size="icon" className="shrink-0">
                  <IconSend2 className="h-4 w-4 rtl:-scale-x-100" />
                </Button>
              </ComposerPrimitive.Send>
            )}
          </div>
        </ComposerPrimitive.Root>
      </div>
    </div>
  );
};

// ── Drag Drop Overlay (used by ChatThread) ──────────────────────────────

export const DragDropOverlay: FC = () => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer?.types.includes('Files')) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Only hide if leaving the container (not entering a child)
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = e.dataTransfer?.files;
    if (files?.length) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dropHandler = (window as any).__chatComposerDropFiles;
      if (dropHandler) dropHandler(files);
    }
  }, []);

  return (
    <div
      className="absolute inset-0 z-30"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      style={{ pointerEvents: isDragging ? 'auto' : 'none' }}
    >
      {isDragging && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-background/80 backdrop-blur-sm border-2 border-dashed border-primary rounded-lg m-4 transition-all animate-in fade-in duration-200">
          <div className="flex flex-col items-center gap-3 text-primary">
            <IconUpload className="h-12 w-12 animate-bounce" />
            <p className="text-sm font-medium">Drop files here to attach</p>
            <p className="text-xs text-muted-foreground">Images, PDFs, Documents</p>
          </div>
        </div>
      )}
    </div>
  );
};
