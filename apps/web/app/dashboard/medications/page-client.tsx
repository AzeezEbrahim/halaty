"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { IconPlus } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { ListToolbar } from "@/components/list-toolbar";
import { MedicationsList } from "@/components/medications/medications-list";
import { MedicationDialog } from "@/components/medications/medication-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { deleteMedication } from "@/lib/actions/medications";
import { trackEvent } from "@/lib/analytics";
import { MEDICATION_STATUS_OPTIONS } from "@/lib/constants/medications";
import type { Medication } from "@/lib/queries/medications";
import type { ViewMode } from "@/components/view-toggle";
import { STORAGE_KEYS } from "@/lib/constants/storage-keys";
import { useLocale } from "@/components/providers/locale-provider";
import { InlineLimitBanner } from "@/components/banners/inline-limit-banner";
import { useOverLimit } from "@/components/providers/over-limit-provider";

const VIEW_MODE_KEY = STORAGE_KEYS.MEDICATIONS_VIEW_MODE;

function loadViewMode(): ViewMode {
  if (typeof window === "undefined") return "list";
  try {
    const stored = localStorage.getItem(VIEW_MODE_KEY);
    if (stored === "list" || stored === "grid") {
      return stored;
    }
  } catch {
    // Ignore errors
  }
  return "list";
}

function saveViewMode(mode: ViewMode) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

interface MedicationsPageClientProps {
  medications: Medication[];
  profileId: string;
}

export function MedicationsPageClient({
  medications,
  profileId,
}: MedicationsPageClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useLocale();
  const { overLimitStatus, activeProfileRestricted } = useOverLimit();

  const isRecordLimitReached = overLimitStatus?.records.isOver ?? false;
  const isCreationDisabled = activeProfileRestricted || isRecordLimitReached;

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingMedication, setEditingMedication] = React.useState<Medication | null>(null);

  // View mode state
  const [viewMode, setViewMode] = React.useState<ViewMode | null>(null);

  // Selection state
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  // Filter state from URL
  const search = searchParams.get("search") ?? "";
  const status = searchParams.get("status") ?? "all";

  // Check if any filters are active
  const hasActiveFilters = Boolean(search) || status !== "all";

  // Delete confirmation state
  const [deleteConfirm, setDeleteConfirm] = React.useState<{
    open: boolean;
    ids: string[];
  }>({ open: false, ids: [] });
  const [isDeleting, setIsDeleting] = React.useState(false);

  // Load view mode from localStorage on mount
  React.useEffect(() => {
    setViewMode(loadViewMode());
  }, []);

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

  // Handle status change
  const handleStatusChange = React.useCallback(
    (value: string) => {
      updateFilters({ status: value });
    },
    [updateFilters]
  );

  // Clear all filters
  const handleClearFilters = React.useCallback(() => {
    router.push(pathname);
  }, [router, pathname]);

  // Handle view mode change
  const handleViewModeChange = React.useCallback((mode: ViewMode) => {
    setViewMode(mode);
    saveViewMode(mode);
  }, []);

  // Memoize primary filter to prevent unnecessary re-renders
  const primaryFilterConfig = React.useMemo(() => ({
    value: status,
    options: MEDICATION_STATUS_OPTIONS,
    placeholder: t("medications.filter.status"),
    onChange: handleStatusChange,
    className: "w-[140px]",
  }), [status, handleStatusChange, t]);

  const handleEdit = (medication: Medication) => {
    setEditingMedication(medication);
    setDialogOpen(true);
  };

  const handleDialogClose = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setEditingMedication(null);
    }
  };

  const handleAddNew = () => {
    setEditingMedication(null);
    setDialogOpen(true);
  };

  const handleBulkDelete = (ids: string[]) => {
    if (ids.length === 0) return;
    setDeleteConfirm({ open: true, ids });
  };

  const handleClearSelection = React.useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const handleToolbarBulkDelete = React.useCallback(() => {
    if (selectedIds.size > 0) {
      handleBulkDelete(Array.from(selectedIds));
    }
  }, [selectedIds]);

  const performDelete = async () => {
    setIsDeleting(true);
    try {
      let successCount = 0;
      let failCount = 0;

      for (const id of deleteConfirm.ids) {
        const result = await deleteMedication(id);
        if (result.success) {
          successCount++;
        } else {
          failCount++;
        }
      }

      if (successCount > 0) {
        toast.success(t("medications.deleteSuccess").replace("{count}", String(successCount)));
        trackEvent("medication_deleted", { count: successCount });
        setSelectedIds(new Set());
        router.refresh();
      }
      if (failCount > 0) {
        toast.error(t("medications.deleteFailed").replace("{count}", String(failCount)));
      }
    } catch {
      toast.error(t("errors.deleteError"));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Over-limit / Profile restriction banners */}
      {activeProfileRestricted && (
        <InlineLimitBanner
          title={t("overLimit.profileRestricted.title")}
          description={t("overLimit.profileRestricted.description")}
        />
      )}
      {!activeProfileRestricted && isRecordLimitReached && overLimitStatus && (
        <InlineLimitBanner
          title={t("overLimit.records.title")}
          description={t("overLimit.records.description")
            .replace("{current}", String(overLimitStatus.records.current))
            .replace("{max}", String(overLimitStatus.records.max))}
        />
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("medications.title")}</h1>
          <p className="text-muted-foreground">
            {t("medications.subtitle")}
          </p>
        </div>
        <Button onClick={handleAddNew} className="gap-2" disabled={isCreationDisabled}>
          <IconPlus className="h-4 w-4" />
          {t("medications.add")}
        </Button>
      </div>

      {/* Toolbar with search, filters, and view toggle */}
      <ListToolbar
        searchPlaceholder={t("medications.searchPlaceholder")}
        searchValue={search}
        onSearchChange={handleSearchChange}
        primaryFilter={primaryFilterConfig}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
        viewMode={viewMode ?? "list"}
        onViewModeChange={handleViewModeChange}
        selectedCount={selectedIds.size}
        onClearSelection={handleClearSelection}
        onBulkDelete={handleToolbarBulkDelete}
      />

      {/* Medications List */}
      <MedicationsList
        medications={medications}
        viewMode={viewMode ?? "list"}
        onEdit={handleEdit}
        onBulkDelete={handleBulkDelete}
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
      />

      {/* Add/Edit Dialog */}
      <MedicationDialog
        profileId={profileId}
        medication={editingMedication}
        open={dialogOpen}
        onOpenChange={handleDialogClose}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteConfirm.open}
        onOpenChange={(open) => setDeleteConfirm((prev) => ({ ...prev, open }))}
        title={deleteConfirm.ids.length === 1 ? t("medications.deleteTitle") : t("medications.deleteMultipleTitle")}
        description={
          deleteConfirm.ids.length === 1
            ? t("medications.deleteDescription")
            : t("medications.deleteMultipleDescription").replace("{count}", String(deleteConfirm.ids.length))
        }
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={performDelete}
        isLoading={isDeleting}
      />
    </div>
  );
}
