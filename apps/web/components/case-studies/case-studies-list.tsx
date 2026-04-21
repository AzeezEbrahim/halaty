"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { IconPresentation } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { EmptyState } from "@/components/empty-state";
import { useLocale } from "@/components/providers/locale-provider";
import { CaseStudiesDataTable } from "@/components/case-studies/case-studies-data-table";
import type { CaseStudyWithShareInfo } from "@/lib/queries/case-studies";

interface CaseStudiesListProps {
  caseStudies: CaseStudyWithShareInfo[];
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  className?: string;
}

export function CaseStudiesList({
  caseStudies,
  onDelete,
  onBulkDelete,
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

  // Empty state check comes first
  if (caseStudies.length === 0) {
    return (
      <EmptyState
        icon={<IconPresentation className="h-12 w-12" />}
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
      <CaseStudiesDataTable
        caseStudies={caseStudies}
        onDelete={onDelete}
        onBulkDelete={onBulkDelete}
        selectedIds={Array.from(selectedIds)}
        onSelectionChange={(ids) => setSelectedIds(new Set(ids))}
      />
    </div>
  );
}
