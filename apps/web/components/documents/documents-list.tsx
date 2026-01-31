"use client";

import * as React from "react";
import { IconFileDescription } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { DocumentCard } from "@/components/documents/document-card";
import { EmptyState } from "@/components/empty-state";
import { ViewToggle, type ViewMode } from "@/components/view-toggle";
import type { Document } from "@/lib/queries/documents";

interface DocumentsListProps {
  documents: Document[];
  onDelete?: (id: string) => void;
  onUpload?: () => void;
  className?: string;
}

export function DocumentsList({
  documents,
  onDelete,
  onUpload,
  className,
}: DocumentsListProps) {
  const [viewMode, setViewMode] = React.useState<ViewMode>("grid");

  if (documents.length === 0) {
    return (
      <EmptyState
        icon={<IconFileDescription className="h-12 w-12" />}
        title="No documents yet"
        description="Upload your first medical document to get started."
        action={
          onUpload
            ? {
                label: "Upload Document",
                onClick: onUpload,
              }
            : undefined
        }
        className={className}
      />
    );
  }

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {documents.length} document{documents.length !== 1 ? "s" : ""}
        </p>
        <ViewToggle view={viewMode} onViewChange={setViewMode} />
      </div>

      {viewMode === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {documents.map((doc) => (
            <DocumentCard
              key={doc.id}
              document={doc}
              viewMode="grid"
              onDelete={onDelete}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {documents.map((doc) => (
            <DocumentCard
              key={doc.id}
              document={doc}
              viewMode="list"
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
