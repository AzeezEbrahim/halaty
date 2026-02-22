"use client";

import { useState, type FC } from "react";
import {
  IconDots,
  IconPencil,
  IconArchive,
  IconArchiveOff,
  IconShare,
  IconShareOff,
  IconTrash,
  IconCheck,
  IconCopy,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { useLocale } from "@/components/providers/locale-provider";
import { useChatContext } from "./chat-provider";

interface ConversationMenuProps {
  conversationId: string;
  title: string;
  isArchived: boolean;
  shareToken?: string | null;
}

export const ConversationMenu: FC<ConversationMenuProps> = ({
  conversationId,
  title,
  isArchived,
  shareToken,
}) => {
  const { t } = useLocale();
  const {
    handleRename,
    handleArchive,
    handleUnarchive,
    handleDelete,
    handleShare,
    handleUnshare,
  } = useChatContext();

  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [renameValue, setRenameValue] = useState(title);
  const [currentShareToken, setCurrentShareToken] = useState(shareToken);
  const [copied, setCopied] = useState(false);

  const shareUrl = currentShareToken
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/share/chat/${currentShareToken}`
    : "";

  const onRename = async () => {
    if (renameValue.trim() && renameValue.trim() !== title) {
      await handleRename(conversationId, renameValue.trim());
    }
    setShowRenameDialog(false);
  };

  const onDelete = async () => {
    await handleDelete(conversationId);
    setShowDeleteDialog(false);
  };

  const onShare = async () => {
    if (currentShareToken) {
      setShowShareDialog(true);
      return;
    }
    const token = await handleShare(conversationId);
    if (token) {
      setCurrentShareToken(token);
      setShowShareDialog(true);
    }
  };

  const onUnshare = async () => {
    await handleUnshare(conversationId);
    setCurrentShareToken(null);
    setShowShareDialog(false);
  };

  const onCopyLink = async () => {
    if (shareUrl) {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-muted"
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
          >
            <IconDots className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem
            onClick={(e: React.MouseEvent) => {
              e.stopPropagation();
              setRenameValue(title);
              setShowRenameDialog(true);
            }}
          >
            <IconPencil className="me-2 h-4 w-4" />
            {t("aiAssistant.chat.rename")}
          </DropdownMenuItem>

          {isArchived ? (
            <DropdownMenuItem
              onClick={(e: React.MouseEvent) => {
                e.stopPropagation();
                handleUnarchive(conversationId);
              }}
            >
              <IconArchiveOff className="me-2 h-4 w-4" />
              {t("aiAssistant.chat.unarchive")}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              onClick={(e: React.MouseEvent) => {
                e.stopPropagation();
                handleArchive(conversationId);
              }}
            >
              <IconArchive className="me-2 h-4 w-4" />
              {t("aiAssistant.chat.archive")}
            </DropdownMenuItem>
          )}

          <DropdownMenuItem
            onClick={(e: React.MouseEvent) => {
              e.stopPropagation();
              onShare();
            }}
          >
            <IconShare className="me-2 h-4 w-4" />
            {t("aiAssistant.chat.share")}
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onClick={(e: React.MouseEvent) => {
              e.stopPropagation();
              setShowDeleteDialog(true);
            }}
          >
            <IconTrash className="me-2 h-4 w-4" />
            {t("aiAssistant.chat.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Rename Dialog */}
      <Dialog open={showRenameDialog} onOpenChange={setShowRenameDialog}>
        <DialogContent onClick={(e: React.MouseEvent) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle>{t("aiAssistant.chat.renameTitle")}</DialogTitle>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setRenameValue(e.target.value)}
            onKeyDown={(e: React.KeyboardEvent) => {
              if (e.key === "Enter") onRename();
            }}
            autoFocus
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowRenameDialog(false)}
            >
              {t("aiAssistant.chat.cancel")}
            </Button>
            <Button onClick={onRename}>
              {t("aiAssistant.chat.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent onClick={(e: React.MouseEvent) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle>{t("aiAssistant.chat.deleteTitle")}</DialogTitle>
            <DialogDescription>
              {t("aiAssistant.chat.deleteDesc")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowDeleteDialog(false)}
            >
              {t("aiAssistant.chat.cancel")}
            </Button>
            <Button variant="destructive" onClick={onDelete}>
              {t("aiAssistant.chat.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Share Dialog */}
      <Dialog open={showShareDialog} onOpenChange={setShowShareDialog}>
        <DialogContent onClick={(e: React.MouseEvent) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle>{t("aiAssistant.chat.shareTitle")}</DialogTitle>
            <DialogDescription>
              {t("aiAssistant.chat.shareDesc")}
            </DialogDescription>
          </DialogHeader>
          {currentShareToken && (
            <div className="flex items-center gap-2">
              <Input value={shareUrl} readOnly className="text-xs" />
              <Button variant="outline" size="icon" onClick={onCopyLink}>
                {copied ? (
                  <IconCheck className="h-4 w-4" />
                ) : (
                  <IconCopy className="h-4 w-4" />
                )}
              </Button>
            </div>
          )}
          <DialogFooter>
            {currentShareToken && (
              <Button variant="outline" onClick={onUnshare}>
                <IconShareOff className="me-2 h-4 w-4" />
                {t("aiAssistant.chat.unshare")}
              </Button>
            )}
            <Button onClick={() => setShowShareDialog(false)}>
              {t("aiAssistant.chat.done")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
