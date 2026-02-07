"use client";

import * as React from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ar, enUS } from "date-fns/locale";
import { IconFileDescription, IconChevronRight } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Badge } from "@workspace/ui/components/badge";
import { useLocale } from "@/components/providers/locale-provider";
import type { Document } from "@/lib/queries/documents";

interface RecentDocumentsListProps {
  documents: Document[];
  className?: string;
}

// Helper to format file format for display
function formatFileFormat(format: string): string {
  return format.toUpperCase();
}

export function RecentDocumentsList({
  documents,
  className,
}: RecentDocumentsListProps) {
  const { t, locale } = useLocale();
  const dateLocale = locale === "ar" ? ar : enUS;

  if (documents.length === 0) {
    return (
      <div className={cn("text-center py-8 text-muted-foreground", className)}>
        <IconFileDescription className="h-8 w-8 mx-auto mb-2 opacity-50" />
        <p className="text-sm">{t("documents.noDocuments")}</p>
      </div>
    );
  }

  return (
    <div className={cn("space-y-1", className)}>
      {documents.map((doc) => (
        <Link
          key={doc.id}
          href={`/dashboard/documents/${doc.id}`}
          className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors group"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <IconFileDescription className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h4 className="font-medium truncate text-sm" dir="auto">{doc.title}</h4>
              <Badge variant="secondary" className="text-xs shrink-0">
                {formatFileFormat(doc.file_format)}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {formatDistanceToNow(new Date(doc.created_at), { addSuffix: true, locale: dateLocale })}
            </p>
          </div>
          <IconChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity rtl:rotate-180" />
        </Link>
      ))}
    </div>
  );
}
