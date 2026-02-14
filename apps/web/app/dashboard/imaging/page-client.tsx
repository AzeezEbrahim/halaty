"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { IconPlus, IconUpload } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import { DatePicker } from "@workspace/ui/components/date-picker";
import { ListToolbar } from "@/components/list-toolbar";
import { ImagingList } from "@/components/imaging/imaging-list";
import { ImagingUploadDialog } from "@/components/imaging/imaging-upload-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { deleteImagingStudy } from "@/lib/actions/imaging";
import { trackEvent } from "@/lib/analytics";
import type { ImagingStudy } from "@/lib/queries/imaging";
import { IMAGING_MAX_SIZE_BYTES } from "@/lib/storage/constraints";
import { getHumanReadableLimit, STORAGE_BUCKETS } from "@workspace/supabase/storage";
import { IMAGING_FILE_EXTENSIONS, IMAGING_MODALITY_OPTIONS } from "@/lib/constants/imaging";
import type { ViewMode } from "@/components/view-toggle";
import { defaultImagingGridViewSettings, type ImagingGridViewSettings } from "@/components/imaging/imaging-list";
import { STORAGE_KEYS } from "@/lib/constants/storage-keys";
import { useLocale } from "@/components/providers/locale-provider";
import { InlineLimitBanner } from "@/components/banners/inline-limit-banner";
import { useOverLimit } from "@/components/providers/over-limit-provider";

const ACCEPTED_EXTENSIONS = IMAGING_FILE_EXTENSIONS;
const MAX_SIZE = IMAGING_MAX_SIZE_BYTES;
const VIEW_MODE_KEY = STORAGE_KEYS.IMAGING_VIEW_MODE;
const COLUMN_SETTINGS_KEY = STORAGE_KEYS.IMAGING_COLUMN_SETTINGS;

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

function loadColumnSettings(): ImagingGridViewSettings {
  if (typeof window === "undefined") return defaultImagingGridViewSettings;
  try {
    const stored = localStorage.getItem(COLUMN_SETTINGS_KEY);
    if (stored) {
      return { ...defaultImagingGridViewSettings, ...JSON.parse(stored) };
    }
  } catch {
    // Ignore parse errors
  }
  return defaultImagingGridViewSettings;
}

function saveColumnSettings(settings: ImagingGridViewSettings) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(COLUMN_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

interface ImagingPageClientProps {
  studies: ImagingStudy[];
  profileId: string;
  authUserId: string;
}

export function ImagingPageClient({
  studies,
  profileId,
  authUserId,
}: ImagingPageClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useLocale();
  const { overLimitStatus, activeProfileRestricted } = useOverLimit();

  const isRecordLimitReached = overLimitStatus?.records.isOver ?? false;
  const isCreationDisabled = activeProfileRestricted || isRecordLimitReached;

  const [showUploadDialog, setShowUploadDialog] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [droppedFiles, setDroppedFiles] = React.useState<File[] | null>(null);
  const dragCounterRef = React.useRef(0);

  // Delete confirmation state
  const [deleteConfirm, setDeleteConfirm] = React.useState<{
    open: boolean;
    ids: string[];
    isBulk: boolean;
  }>({ open: false, ids: [], isBulk: false });
  const [isDeleting, setIsDeleting] = React.useState(false);

  // View mode state
  const [viewMode, setViewMode] = React.useState<ViewMode | null>(null);

  // Column settings state
  const [columnSettings, setColumnSettings] = React.useState<ImagingGridViewSettings>(defaultImagingGridViewSettings);

  // Selection state for bulk actions
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  // Clear selection when view mode changes
  React.useEffect(() => {
    setSelectedIds(new Set());
  }, [viewMode]);

  // Filter state from URL
  const search = searchParams.get("search") ?? "";
  const modality = searchParams.get("modality") ?? "all";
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

  // Load view mode and column settings from localStorage on mount
  React.useEffect(() => {
    setViewMode(loadViewMode());
    setColumnSettings(loadColumnSettings());
  }, []);

  // Count active advanced filters
  const activeAdvancedFilterCount = React.useMemo(() => {
    let count = 0;
    if (dateFrom) count++;
    if (dateTo) count++;
    return count;
  }, [dateFrom, dateTo]);

  // Check if any filters are active
  const hasActiveFilters = Boolean(search) || modality !== "all" || activeAdvancedFilterCount > 0;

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

  // Handle modality change
  const handleModalityChange = React.useCallback(
    (value: string) => {
      updateFilters({ modality: value });
    },
    [updateFilters]
  );

  // Handle advanced filter changes
  const handleAdvancedFilterChange = React.useCallback(
    (key: string, value: string) => {
      if (key === "dateFrom") {
        setLocalDateFrom(value);
      } else if (key === "dateTo") {
        setLocalDateTo(value);
      }
      updateFilters({ [key]: value || null });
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

  // Handle column setting change (reserved for column customization UI)
  const _handleColumnSettingChange = React.useCallback((id: string, checked: boolean) => {
    setColumnSettings((prev) => {
      const newSettings = { ...prev, [id]: checked };
      saveColumnSettings(newSettings);
      return newSettings;
    });
  }, []);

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

  // Memoize primary filter to prevent unnecessary re-renders
  const primaryFilterConfig = React.useMemo(() => ({
    value: modality,
    options: IMAGING_MODALITY_OPTIONS,
    placeholder: t("imaging.filter.modality"),
    onChange: handleModalityChange,
    className: "w-[160px]",
  }), [modality, handleModalityChange, t]);

  // Validate DICOM file
  const validateDicomFile = (file: File): boolean => {
    const hasValidExtension = ACCEPTED_EXTENSIONS.some((ext) =>
      file.name.toLowerCase().endsWith(ext.toLowerCase())
    );
    // Accept files without extension (common for DICOM) or with valid extension
    if (!hasValidExtension && file.name.includes(".")) {
      return false;
    }
    if (file.size > MAX_SIZE) {
      return false;
    }
    return true;
  };

  // Handle drag events
  const handleDragEnter = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.types.includes("Files")) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    // Validate files
    const validFiles: File[] = [];
    for (const file of files) {
      if (validateDicomFile(file)) {
        validFiles.push(file);
      } else {
        toast.error(
          `${file.name}: ${t("toast.invalidDicomFile").replace("{limit}", getHumanReadableLimit(STORAGE_BUCKETS.IMAGING))}`
        );
      }
    }

    if (validFiles.length > 0) {
      setDroppedFiles(validFiles);
      setShowUploadDialog(true);
    }
  }, []);

  // Reset dropped files when dialog closes
  React.useEffect(() => {
    if (!showUploadDialog) {
      setDroppedFiles(null);
    }
  }, [showUploadDialog]);

  const handleDelete = (id: string) => {
    setDeleteConfirm({ open: true, ids: [id], isBulk: false });
  };

  const handleBulkDelete = (ids: string[]) => {
    if (ids.length === 0) return;
    setDeleteConfirm({ open: true, ids, isBulk: true });
  };

  const performDelete = async () => {
    setIsDeleting(true);
    try {
      let successCount = 0;
      let failCount = 0;

      for (const id of deleteConfirm.ids) {
        const result = await deleteImagingStudy(id);
        if (result.success) {
          successCount++;
        } else {
          failCount++;
        }
      }

      if (successCount > 0) {
        toast.success(
          deleteConfirm.isBulk
            ? t("imaging.deleteMultipleSuccess").replace("{count}", String(successCount))
            : t("imaging.deleteSuccess")
        );
        trackEvent("imaging_deleted", { count: successCount });
        setSelectedIds(new Set()); // Clear selection after delete
        router.refresh();
      }
      if (failCount > 0) {
        toast.error(t("imaging.deleteFailed").replace("{count}", String(failCount)));
      }
    } catch {
      toast.error(t("errors.deleteError"));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      className="relative flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
        {/* Drag overlay */}
        {isDragging && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm border-2 border-dashed border-primary rounded-lg m-2">
            <div className="flex flex-col items-center gap-2 text-primary">
              <IconUpload className="h-12 w-12" />
              <p className="text-lg font-medium">{t("imaging.dropToUpload")}</p>
              <p className="text-sm text-muted-foreground">
                {t("imaging.dropHint").replace("{limit}", getHumanReadableLimit(STORAGE_BUCKETS.IMAGING))}
              </p>
            </div>
          </div>
        )}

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
            <h1 className="text-2xl font-semibold">{t("imaging.title")}</h1>
            <p className="text-muted-foreground">
              {t("imaging.subtitle")}
            </p>
          </div>
          <Button onClick={() => setShowUploadDialog(true)} className="gap-2" disabled={isCreationDisabled}>
            <IconPlus className="h-4 w-4" />
            {t("imaging.upload")}
          </Button>
        </div>

        {/* Toolbar with search, filters, and view toggle */}
        <ListToolbar
          searchPlaceholder={t("imaging.searchPlaceholder")}
          searchValue={search}
          onSearchChange={handleSearchChange}
          primaryFilter={primaryFilterConfig}
          advancedFilters={
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="dateFrom">{t("common.from")}</Label>
                <DatePicker
                  id="dateFrom"
                  value={localDateFrom}
                  onChange={(value) => handleAdvancedFilterChange("dateFrom", value)}
                  placeholder={t("common.from")}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="dateTo">{t("common.to")}</Label>
                <DatePicker
                  id="dateTo"
                  value={localDateTo}
                  onChange={(value) => handleAdvancedFilterChange("dateTo", value)}
                  placeholder={t("common.to")}
                />
              </div>
            </div>
          }
          advancedFiltersTitle={t("imaging.filter.filterByDate")}
          advancedFiltersDescription={t("imaging.filter.filterDescription")}
          activeAdvancedFilterCount={activeAdvancedFilterCount}
          onClearFilters={handleClearFilters}
          hasActiveFilters={hasActiveFilters}
          viewMode={viewMode ?? "list"}
          onViewModeChange={handleViewModeChange}
          selectedCount={selectedIds.size}
          onClearSelection={handleClearSelection}
          onBulkDelete={handleBulkDeleteAction}
        />

        {/* Imaging List */}
        <ImagingList
          studies={studies}
          viewMode={viewMode ?? "list"}
          gridSettings={columnSettings}
          onDelete={handleDelete}
          onBulkDelete={handleBulkDelete}
          onUpload={() => setShowUploadDialog(true)}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
        />

        {/* Upload Dialog */}
        <ImagingUploadDialog
          open={showUploadDialog}
          onOpenChange={setShowUploadDialog}
          profileId={profileId}
          authUserId={authUserId}
          initialFiles={droppedFiles}
        />

        {/* Delete Confirmation Dialog */}
        <ConfirmDialog
          open={deleteConfirm.open}
          onOpenChange={(open) => setDeleteConfirm((prev) => ({ ...prev, open }))}
          title={deleteConfirm.isBulk ? t("imaging.deleteMultipleTitle") : t("imaging.deleteTitle")}
          description={
            deleteConfirm.isBulk
              ? t("imaging.deleteMultipleDescription").replace("{count}", String(deleteConfirm.ids.length))
              : t("imaging.deleteDescription")
          }
          confirmLabel={t("common.delete")}
          variant="destructive"
          onConfirm={performDelete}
          isLoading={isDeleting}
        />
      </div>
  );
}
