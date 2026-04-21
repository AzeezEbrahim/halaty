"use client";

import * as React from "react";
import { IconFolder } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { EmptyState } from "@/components/empty-state";
import type { ViewMode } from "@/components/view-toggle";
import { useLocale } from "@/components/providers/locale-provider";
import { DocumentGridCard, type GridViewSettings } from "@/components/documents/document-grid-card";
import { DocumentsDataTable } from "@/components/documents/documents-data-table";
import type { Document } from "@/lib/queries/documents";

interface DocumentsListProps {
  documents: Document[];
  viewMode: ViewMode;
  gridSettings: GridViewSettings;
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  onUpload?: () => void;
  onSelect?: (doc: Document) => void;
  onPreview?: (doc: Document) => void;
  activeId?: string;
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  className?: string;
}

export function DocumentsList({
  documents,
  viewMode,
  gridSettings,
  onDelete,
  onBulkDelete,
  onUpload,
  onSelect,
  onPreview,
  activeId,
  selectedIds: controlledSelectedIds,
  onSelectionChange,
  className,
}: DocumentsListProps) {
  const { t } = useLocale();

  // Use controlled state if provided, otherwise local state
  const [localSelectedIds, setLocalSelectedIds] = React.useState<Set<string>>(new Set());
  const selectedIds = controlledSelectedIds ?? localSelectedIds;
  const setSelectedIds = onSelectionChange ?? setLocalSelectedIds;

  // Clear selection when view mode changes (only for local state)
  React.useEffect(() => {
    if (!controlledSelectedIds) {
      setLocalSelectedIds(new Set());
    }
  }, [viewMode, controlledSelectedIds]);

  // Grid selection handler
  const handleSelectItem = React.useCallback((id: string, checked: boolean) => {
    const next = new Set(selectedIds);
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    setSelectedIds(next);
  }, [selectedIds, setSelectedIds]);

  // Empty state check comes first
  if (documents.length === 0) {
    return (
      <EmptyState
        icon={<IconFolder className="h-12 w-12" />}
        title={t("documents.noDocuments")}
        description={t("documents.emptyDescription")}
        action={
          onUpload
            ? {
                label: t("documents.upload"),
                onClick: onUpload,
              }
            : undefined
        }
        className={className}
      />
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      {/* Content */}
      {viewMode === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {documents.map((doc) => (
            <DocumentGridCard
              key={doc.id}
              document={doc}
              settings={gridSettings}
              isSelected={selectedIds.has(doc.id)}
              onSelect={(checked) => handleSelectItem(doc.id, checked)}
              onDelete={onDelete}
              onClick={onSelect}
              className={activeId === doc.id ? "ring-2 ring-primary" : undefined}
            />
          ))}
        </div>
      ) : (
        <DocumentsDataTable
          documents={documents}
          onDelete={onDelete}
          onBulkDelete={onBulkDelete}
          onPreview={onPreview}
          activeId={activeId}
          selectedIds={Array.from(selectedIds)}
          onSelectionChange={(ids) => setSelectedIds(new Set(ids))}
        />
      )}
    </div>
  );
}
