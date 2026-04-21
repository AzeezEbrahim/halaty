"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { IconPlus } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import { DatePicker } from "@workspace/ui/components/date-picker";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ListToolbar } from "@/components/list-toolbar";
import { CaseStudiesList } from "@/components/case-studies/case-studies-list";
import { deleteCaseStudy, bulkDeleteCaseStudies } from "@/lib/actions/case-studies";
import type { CaseStudyWithShareInfo } from "@/lib/queries/case-studies";
import { SHARE_STATUS_OPTIONS } from "@/lib/constants/case-studies";
import { useLocale } from "@/components/providers/locale-provider";

interface CaseStudiesPageClientProps {
  caseStudies: CaseStudyWithShareInfo[];
  authUserId: string;
}

export function CaseStudiesPageClient({
  caseStudies,
  authUserId,
}: CaseStudiesPageClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useLocale();
  // State
  const [isDeleting, setIsDeleting] = React.useState<string | null>(null);

  // Delete confirmation dialogs
  const [deleteConfirmId, setDeleteConfirmId] = React.useState<string | null>(null);
  const [bulkDeleteConfirmIds, setBulkDeleteConfirmIds] = React.useState<string[] | null>(null);

  // Selection state for bulk actions
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  // Filter state from URL
  const search = searchParams.get("search") ?? "";
  const shareStatus = searchParams.get("shareStatus") ?? "all";
  const dateFrom = searchParams.get("dateFrom") ?? "";
  const dateTo = searchParams.get("dateTo") ?? "";

  // Local state for advanced filters
  const [localDateFrom, setLocalDateFrom] = React.useState(dateFrom);
  const [localDateTo, setLocalDateTo] = React.useState(dateTo);

  // Sync local state with URL
  React.useEffect(() => {
    setLocalDateFrom(dateFrom);
    setLocalDateTo(dateTo);
  }, [dateFrom, dateTo]);

  // Count active advanced filters
  const activeAdvancedFilterCount = React.useMemo(() => {
    let count = 0;
    if (dateFrom) count++;
    if (dateTo) count++;
    return count;
  }, [dateFrom, dateTo]);

  // Check if any filters are active
  const hasActiveFilters = Boolean(search) || shareStatus !== "all" || activeAdvancedFilterCount > 0;

  // Update URL with filters
  const updateFilters = React.useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());

      Object.entries(updates).forEach(([key, value]) => {
        if (value && value !== "all") {
          params.set(key, value);
        } else {
          params.delete(key);
        }
      });

      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );

  // Handle search change
  const handleSearchChange = React.useCallback(
    (value: string) => {
      updateFilters({ search: value || null });
    },
    [updateFilters]
  );

  // Handle share status change
  const handleShareStatusChange = React.useCallback(
    (value: string) => {
      updateFilters({ shareStatus: value });
    },
    [updateFilters]
  );

  // Handle advanced filter changes
  const handleAdvancedFilterChange = React.useCallback(
    (key: string, value: string) => {
      switch (key) {
        case "dateFrom":
          setLocalDateFrom(value);
          break;
        case "dateTo":
          setLocalDateTo(value);
          break;
      }
      updateFilters({ [key]: value || null });
    },
    [updateFilters]
  );

  // Clear all filters
  const handleClearFilters = React.useCallback(() => {
    router.push(pathname);
  }, [router, pathname]);

  // Handle clear selection
  const handleClearSelection = React.useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  // Handle bulk delete action
  const handleBulkDeleteAction = React.useCallback(() => {
    if (selectedIds.size > 0) {
      handleBulkDelete(Array.from(selectedIds));
    }
  }, [selectedIds]);

  // Translation map for case study share status filter labels
  const caseStudyStatusLabels: Record<string, string> = React.useMemo(() => ({
    all: t("caseStudies.filter.allStatus"),
    shared: t("caseStudies.filter.shared"),
    not_shared: t("caseStudies.filter.notShared"),
    expired: t("caseStudies.filter.expired"),
  }), [t]);

  // Memoize primary filter to prevent unnecessary re-renders
  const primaryFilterConfig = React.useMemo(() => ({
    value: shareStatus,
    options: SHARE_STATUS_OPTIONS.map((opt) => ({
      ...opt,
      label: caseStudyStatusLabels[opt.value] ?? opt.label,
    })),
    placeholder: t("caseStudies.filter.shareStatus"),
    onChange: handleShareStatusChange,
  }), [shareStatus, handleShareStatusChange, t, caseStudyStatusLabels]);

  const handleDelete = (id: string) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = async () => {
    if (!deleteConfirmId) return;

    setIsDeleting(deleteConfirmId);
    try {
      const result = await deleteCaseStudy(deleteConfirmId);
      if (result.success) {
        toast.success(t("caseStudies.deleteSuccess"));
      } else {
        toast.error(result.error?._form?.[0] ?? t("caseStudies.deleteFailed"));
      }
    } catch {
      toast.error(t("errors.deleteError"));
    } finally {
      setIsDeleting(null);
    }
  };

  const handleBulkDelete = (ids: string[]) => {
    setBulkDeleteConfirmIds(ids);
  };

  const confirmBulkDelete = async () => {
    if (!bulkDeleteConfirmIds) return;

    try {
      const result = await bulkDeleteCaseStudies(bulkDeleteConfirmIds);
      if (result.success) {
        const count = result.data?.deleted ?? bulkDeleteConfirmIds.length;
        toast.success(t("caseStudies.deleteMultipleSuccess").replace("{count}", String(count)));
        setSelectedIds(new Set()); // Clear selection after delete
      } else {
        toast.error(result.error?._form?.[0] ?? t("caseStudies.deleteFailed"));
      }
    } catch {
      toast.error(t("errors.deleteError"));
    }
  };

  // Suppress unused variable warning - authUserId may be used in future
  void authUserId;

  return (
    <div className="relative flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("caseStudies.title")}</h1>
          <p className="text-muted-foreground">
            {t("caseStudies.subtitle")}
          </p>
        </div>
        <Button asChild className="gap-2">
          <Link href="/dashboard/case-studies/new">
            <IconPlus className="h-4 w-4" />
            {t("caseStudies.create")}
          </Link>
        </Button>
      </div>

      {/* Toolbar with search, filters, and view toggle */}
      <ListToolbar
        searchPlaceholder={t("caseStudies.searchPlaceholder")}
        searchValue={search}
        onSearchChange={handleSearchChange}
        primaryFilter={primaryFilterConfig}
        advancedFilters={
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="dateFrom">{t("caseStudies.filter.createdFrom")}</Label>
              <DatePicker
                id="dateFrom"
                value={localDateFrom}
                onChange={(value) => handleAdvancedFilterChange("dateFrom", value)}
                placeholder={t("common.from")}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="dateTo">{t("caseStudies.filter.createdTo")}</Label>
              <DatePicker
                id="dateTo"
                value={localDateTo}
                onChange={(value) => handleAdvancedFilterChange("dateTo", value)}
                placeholder={t("common.to")}
              />
            </div>
          </div>
        }
        advancedFiltersTitle={t("caseStudies.filter.additionalFilters")}
        advancedFiltersDescription={t("caseStudies.filter.filterDescription")}
        activeAdvancedFilterCount={activeAdvancedFilterCount}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
        viewMode="list"
        onViewModeChange={() => {}}
        hideViewToggle
        selectedCount={selectedIds.size}
        onClearSelection={handleClearSelection}
        onBulkDelete={handleBulkDeleteAction}
      />

      {/* Case Studies List */}
      <CaseStudiesList
        caseStudies={caseStudies}
        onDelete={handleDelete}
        onBulkDelete={handleBulkDelete}
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={!!deleteConfirmId}
        onOpenChange={(open) => !open && setDeleteConfirmId(null)}
        title={t("caseStudies.deleteTitle")}
        description={t("caseStudies.deleteDescription")}
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={confirmDelete}
        isLoading={!!isDeleting}
      />

      {/* Bulk Delete Confirmation Dialog */}
      <ConfirmDialog
        open={!!bulkDeleteConfirmIds}
        onOpenChange={(open) => !open && setBulkDeleteConfirmIds(null)}
        title={t("caseStudies.deleteMultipleTitle")}
        description={t("caseStudies.deleteMultipleDescription").replace("{count}", String(bulkDeleteConfirmIds?.length ?? 0))}
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={confirmBulkDelete}
      />
    </div>
  );
}
