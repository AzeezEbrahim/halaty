"use client";

import * as React from "react";
import Link from "next/link";
import { IconX, IconExternalLink, IconLoader2 } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { DocumentViewer } from "@/components/documents/document-viewer";
import { useLocale } from "@/components/providers/locale-provider";
import { getDocumentSignedUrlAction } from "@/lib/actions/documents";
import type { Document } from "@/lib/queries/documents";

interface DocumentPreviewPanelProps {
  document: Document;
  onClose: () => void;
}

export function DocumentPreviewPanel({
  document,
  onClose,
}: DocumentPreviewPanelProps) {
  const { t } = useLocale();
  const [signedUrl, setSignedUrl] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setSignedUrl(null);

    getDocumentSignedUrlAction(document.file_path).then((url) => {
      if (!cancelled) {
        setSignedUrl(url);
        setIsLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [document.id, document.file_path]);

  return (
    <div className="flex h-full flex-col border-s bg-background">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <h3 className="truncate text-sm font-medium">{document.title}</h3>
        <div className="flex items-center gap-1 shrink-0">
          <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
            <Link href={`/dashboard/documents/${document.id}`}>
              <IconExternalLink className="h-4 w-4" />
              <span className="sr-only">{t("documents.openFullView")}</span>
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={onClose}
          >
            <IconX className="h-4 w-4" />
            <span className="sr-only">{t("common.close")}</span>
          </Button>
        </div>
      </div>

      {/* Preview */}
      <div className="flex-1 min-h-0">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <IconLoader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <DocumentViewer
            signedUrl={signedUrl}
            fileName={document.file_name}
            fileFormat={document.file_format}
            imageDisplayMode="fit"
            hideDownload
            className="h-full border-0 rounded-none"
          />
        )}
      </div>
    </div>
  );
}
