"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { IconFolder } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { EmptyState } from "@/components/empty-state";
import { useLocale } from "@/components/providers/locale-provider";
import type { ViewMode } from "@/components/view-toggle";
import { CaseStudyCard } from "@/components/case-studies/case-study-card";
import { CaseStudiesDataTable } from "@/components/case-studies/case-studies-data-table";
import type { CaseStudyWithShareInfo } from "@/lib/queries/case-studies";
import type { CaseStudyGridViewSettings } from "@/app/dashboard/case-studies/page-client";

interface CaseStudiesListProps {
  caseStudies: CaseStudyWithShareInfo[];
  viewMode: ViewMode;
  gridSettings: CaseStudyGridViewSettings;
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  onDuplicate?: (id: string) => void;
  isDuplicating?: string | null;
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  className?: string;
}

export function CaseStudiesList({
  caseStudies,
  viewMode,
  gridSettings,
  onDelete,
  onBulkDelete,
  onDuplicate,
  isDuplicating,
  selectedIds: controlledSelectedIds,
  onSelectionChange,
  className,
}: CaseStudiesListProps) {
  const router = useRouter();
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
  if (caseStudies.length === 0) {
    return (
      <EmptyState
        icon={<IconFolder className="h-12 w-12" />}
        title={t("caseStudies.noCaseStudies")}
        description={t("caseStudies.subtitle")}
        action={{
          label: t("caseStudies.create"),
          onClick: () => {
            router.push("/dashboard/case-studies/new");
          },
        }}
        className={className}
      />
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      {/* Content */}
      {viewMode === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {caseStudies.map((caseStudy) => (
            <CaseStudyCard
              key={caseStudy.id}
              caseStudy={caseStudy}
              settings={gridSettings}
              isSelected={selectedIds.has(caseStudy.id)}
              onSelect={(checked) => handleSelectItem(caseStudy.id, checked)}
              onDelete={onDelete}
              onDuplicate={onDuplicate}
              isDuplicating={isDuplicating === caseStudy.id}
            />
          ))}
        </div>
      ) : (
        <CaseStudiesDataTable
          caseStudies={caseStudies}
          onDelete={onDelete}
          onBulkDelete={onBulkDelete}
          onDuplicate={onDuplicate}
          isDuplicating={isDuplicating}
          selectedIds={Array.from(selectedIds)}
          onSelectionChange={(ids) => setSelectedIds(new Set(ids))}
        />
      )}
    </div>
  );
}
