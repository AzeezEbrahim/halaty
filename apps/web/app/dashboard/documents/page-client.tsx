"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { IconPlus, IconUpload, IconCamera } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { DatePicker } from "@workspace/ui/components/date-picker";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ListToolbar } from "@/components/list-toolbar";
import { DocumentsList } from "@/components/documents/documents-list";
import { DocumentPreviewPanel } from "@/components/documents/document-preview-panel";
import { DocumentUploadDialog } from "@/components/documents/document-upload-dialog";
import { useLocale } from "@/components/providers/locale-provider";
import { deleteDocument, bulkDeleteDocuments } from "@/lib/actions/documents";
import { trackEvent } from "@/lib/analytics";
import type { Document } from "@/lib/queries/documents";
import { DOCUMENT_FORMAT_OPTIONS } from "@/lib/constants/documents";
import {
  DOCUMENT_ALLOWED_MIME_TYPES,
  DOCUMENT_MAX_SIZE_BYTES,
} from "@/lib/storage/constraints";
import { getHumanReadableLimit, STORAGE_BUCKETS } from "@workspace/supabase/storage";
import type { ViewMode } from "@/components/view-toggle";
import { defaultGridViewSettings, type GridViewSettings } from "@/components/documents/document-grid-card";
import { STORAGE_KEYS } from "@/lib/constants/storage-keys";

const ACCEPTED_TYPES = DOCUMENT_ALLOWED_MIME_TYPES;
const MAX_SIZE = DOCUMENT_MAX_SIZE_BYTES;
const VIEW_MODE_KEY = STORAGE_KEYS.DOCUMENTS_VIEW_MODE;
const COLUMN_SETTINGS_KEY = STORAGE_KEYS.DOCUMENTS_COLUMN_SETTINGS;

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

function loadColumnSettings(): GridViewSettings {
  if (typeof window === "undefined") return defaultGridViewSettings;
  try {
    const stored = localStorage.getItem(COLUMN_SETTINGS_KEY);
    if (stored) {
      return { ...defaultGridViewSettings, ...JSON.parse(stored) };
    }
  } catch {
    // Ignore parse errors
  }
  return defaultGridViewSettings;
}

function saveColumnSettings(settings: GridViewSettings) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(COLUMN_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

interface DocumentsPageClientProps {
  documents: Document[];
  profileId: string;
  authUserId: string;
}

export function DocumentsPageClient({
  documents,
  profileId,
  authUserId,
}: DocumentsPageClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useLocale();
  // Upload dialog state
  const [showUploadDialog, setShowUploadDialog] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [droppedFiles, setDroppedFiles] = React.useState<File[] | null>(null);
  const dragCounterRef = React.useRef(0);
  const pageCameraRef = React.useRef<HTMLInputElement>(null);

  // Delete confirmation dialogs
  const [deleteConfirmId, setDeleteConfirmId] = React.useState<string | null>(null);
  const [bulkDeleteConfirmIds, setBulkDeleteConfirmIds] = React.useState<string[] | null>(null);

  // View mode state
  const [viewMode, setViewMode] = React.useState<ViewMode | null>(null);

  // Column settings state
  const [columnSettings, setColumnSettings] = React.useState<GridViewSettings>(defaultGridViewSettings);

  // Selection state for bulk actions
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  // Preview panel state (desktop only)
  const [selectedDocument, setSelectedDocument] = React.useState<Document | null>(null);

  // Clear selection when view mode changes
  React.useEffect(() => {
    setSelectedIds(new Set());
  }, [viewMode]);

  // Filter state from URL
  const search = searchParams.get("search") ?? "";
  const format = searchParams.get("format") ?? "all";
  const dateFrom = searchParams.get("dateFrom") ?? "";
  const dateTo = searchParams.get("dateTo") ?? "";
  const hospital = searchParams.get("hospital") ?? "";
  const doctor = searchParams.get("doctor") ?? "";

  // Local state for advanced filters
  const [localDateFrom, setLocalDateFrom] = React.useState(dateFrom);
  const [localDateTo, setLocalDateTo] = React.useState(dateTo);
  const [localHospital, setLocalHospital] = React.useState(hospital);
  const [localDoctor, setLocalDoctor] = React.useState(doctor);

  // Sync local state with URL
  React.useEffect(() => {
    setLocalDateFrom(dateFrom);
    setLocalDateTo(dateTo);
    setLocalHospital(hospital);
    setLocalDoctor(doctor);
  }, [dateFrom, dateTo, hospital, doctor]);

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
    if (hospital) count++;
    if (doctor) count++;
    return count;
  }, [dateFrom, dateTo, hospital, doctor]);

  // Check if any filters are active
  const hasActiveFilters = Boolean(search) || format !== "all" || activeAdvancedFilterCount > 0;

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

  // Handle format change
  const handleFormatChange = React.useCallback(
    (value: string) => {
      updateFilters({ format: value });
    },
    [updateFilters]
  );

  // Handle advanced filter changes
  const handleAdvancedFilterChange = React.useCallback(
    (key: string, value: string) => {
      // Update local state
      switch (key) {
        case "dateFrom":
          setLocalDateFrom(value);
          break;
        case "dateTo":
          setLocalDateTo(value);
          break;
        case "hospital":
          setLocalHospital(value);
          break;
        case "doctor":
          setLocalDoctor(value);
          break;
      }
      // Update URL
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

  // Handle document selection (preview on desktop, navigate on mobile)
  const handleDocumentSelect = React.useCallback(
    (doc: Document) => {
      const isDesktop = window.matchMedia("(min-width: 1024px)").matches;
      if (isDesktop) {
        setSelectedDocument((prev) => (prev?.id === doc.id ? null : doc));
      } else {
        router.push(`/dashboard/documents/${doc.id}`);
      }
    },
    [router]
  );

  // Clear preview when selected document is deleted
  React.useEffect(() => {
    if (selectedDocument && !documents.find((d) => d.id === selectedDocument.id)) {
      setSelectedDocument(null);
    }
  }, [documents, selectedDocument]);

  // Memoize primary filter to prevent unnecessary re-renders
  const translatedFormatOptions = React.useMemo(() =>
    DOCUMENT_FORMAT_OPTIONS.map((opt) =>
      opt.value === "all" ? { ...opt, label: t("documents.filter.allFormats") } : opt
    ), [t]);

  const primaryFilterConfig = React.useMemo(() => ({
    value: format,
    options: translatedFormatOptions,
    placeholder: t("documents.filter.format"),
    onChange: handleFormatChange,
  }), [format, translatedFormatOptions, handleFormatChange, t]);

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

    const droppedItems = Array.from(e.dataTransfer.files);
    if (droppedItems.length === 0) return;

    // Filter valid files
    const validFiles = droppedItems.filter((file) => {
      const isValidType = (ACCEPTED_TYPES as readonly string[]).includes(file.type) ||
        /\.(pdf|jpe?g|png|webp|heic|heif|tiff?|gif|bmp)$/i.test(file.name);
      if (!isValidType) {
        toast.error(`${file.name}: ${t("toast.pleaseUploadPdfOrImage")}`);
        return false;
      }
      if (file.size > MAX_SIZE) {
        toast.error(`${file.name}: ${t("toast.fileTooLarge").replace("{limit}", getHumanReadableLimit(STORAGE_BUCKETS.DOCUMENTS))}`);
        return false;
      }
      return true;
    });

    if (validFiles.length === 0) return;

    setDroppedFiles(validFiles);
    setShowUploadDialog(true);
  }, [t]);

  // Reset dropped files when dialog closes
  React.useEffect(() => {
    if (!showUploadDialog) {
      setDroppedFiles(null);
    }
  }, [showUploadDialog]);

  const handleDelete = (id: string) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = async () => {
    if (!deleteConfirmId) return;

    setIsDeleting(deleteConfirmId);
    try {
      const result = await deleteDocument(deleteConfirmId);
      if (result.success) {
        toast.success(t("documents.deleteSuccess"));
        trackEvent("document_deleted", { count: 1 });
      } else {
        toast.error(result.error?._form?.[0] ?? t("documents.deleteFailed"));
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
      const result = await bulkDeleteDocuments(bulkDeleteConfirmIds);
      if (result.success) {
        const count = result.data?.deleted ?? bulkDeleteConfirmIds.length;
        toast.success(t("documents.deleteMultipleSuccess").replace("{count}", String(count)));
        trackEvent("document_deleted", { count });
        setSelectedIds(new Set()); // Clear selection after delete
      } else {
        toast.error(result.error?._form?.[0] ?? t("documents.deleteFailed"));
      }
    } catch {
      toast.error(t("errors.deleteError"));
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
            <p className="text-lg font-medium">{t("documents.dropToUpload")}</p>
            <p className="text-sm text-muted-foreground">
              {t("documents.dropHint").replace("{limit}", getHumanReadableLimit(STORAGE_BUCKETS.DOCUMENTS))}
            </p>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("documents.title")}</h1>
          <p className="text-muted-foreground">
            {t("documents.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => pageCameraRef.current?.click()}
            className="gap-2 sm:hidden"
          >
            <IconCamera className="h-4 w-4" />
            {t("documentUpload.useCamera")}
          </Button>
          <Button onClick={() => setShowUploadDialog(true)} className="gap-2">
            <IconPlus className="h-4 w-4" />
            {t("documents.uploadRecord")}
          </Button>
        </div>
        {/* Hidden camera input for mobile capture */}
        <input
          ref={pageCameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            const files = e.target.files;
            if (!files || files.length === 0) return;
            setDroppedFiles(Array.from(files));
            setShowUploadDialog(true);
            if (pageCameraRef.current) pageCameraRef.current.value = "";
          }}
          className="hidden"
        />
      </div>

      {/* Toolbar with search, filters, and view toggle */}
      <ListToolbar
        searchPlaceholder={t("documents.searchPlaceholder")}
        searchValue={search}
        onSearchChange={handleSearchChange}
        primaryFilter={primaryFilterConfig}
        advancedFilters={
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="dateFrom">{t("common.dateFrom")}</Label>
              <DatePicker
                id="dateFrom"
                value={localDateFrom}
                onChange={(value) => handleAdvancedFilterChange("dateFrom", value)}
                placeholder={t("common.from")}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="dateTo">{t("common.dateTo")}</Label>
              <DatePicker
                id="dateTo"
                value={localDateTo}
                onChange={(value) => handleAdvancedFilterChange("dateTo", value)}
                placeholder={t("common.to")}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="hospital">{t("documents.filter.hospital")}</Label>
              <Input
                id="hospital"
                type="text"
                placeholder={t("documents.filter.filterByHospital")}
                value={localHospital}
                onChange={(e) => handleAdvancedFilterChange("hospital", e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="doctor">{t("documents.filter.doctor")}</Label>
              <Input
                id="doctor"
                type="text"
                placeholder={t("documents.filter.filterByDoctor")}
                value={localDoctor}
                onChange={(e) => handleAdvancedFilterChange("doctor", e.target.value)}
              />
            </div>
          </div>
        }
        advancedFiltersTitle={t("documents.filter.additionalFilters")}
        advancedFiltersDescription={t("documents.filter.filterDescription")}
        activeAdvancedFilterCount={activeAdvancedFilterCount}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
        viewMode={viewMode ?? "list"}
        onViewModeChange={handleViewModeChange}
        selectedCount={selectedIds.size}
        onClearSelection={handleClearSelection}
        onBulkDelete={handleBulkDeleteAction}
      />

      {/* Documents List + Preview Split */}
      <div
        className={
          selectedDocument
            ? "grid grid-cols-1 lg:grid-cols-[1fr_480px] gap-0 lg:gap-0 min-h-0 flex-1"
            : "flex-1 min-h-0"
        }
      >
        <div className="min-w-0">
          <DocumentsList
            documents={documents}
            viewMode={viewMode ?? "list"}
            gridSettings={columnSettings}
            onDelete={handleDelete}
            onBulkDelete={handleBulkDelete}
            onUpload={() => setShowUploadDialog(true)}
            onSelect={handleDocumentSelect}
            onPreview={handleDocumentSelect}
            activeId={selectedDocument?.id}
            selectedIds={selectedIds}
            onSelectionChange={setSelectedIds}
          />
        </div>

        {/* Preview Panel (desktop only) */}
        {selectedDocument && (
          <div className="hidden lg:block h-[calc(100vh-220px)] sticky top-4 rounded-md border overflow-hidden">
            <DocumentPreviewPanel
              document={selectedDocument}
              onClose={() => setSelectedDocument(null)}
            />
          </div>
        )}
      </div>

      {/* Upload Dialog */}
      <DocumentUploadDialog
        open={showUploadDialog}
        onOpenChange={setShowUploadDialog}
        profileId={profileId}
        authUserId={authUserId}
        initialFiles={droppedFiles}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={!!deleteConfirmId}
        onOpenChange={(open) => !open && setDeleteConfirmId(null)}
        title={t("documents.deleteTitle")}
        description={t("documents.deleteDescription")}
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={confirmDelete}
        isLoading={!!isDeleting}
      />

      {/* Bulk Delete Confirmation Dialog */}
      <ConfirmDialog
        open={!!bulkDeleteConfirmIds}
        onOpenChange={(open) => !open && setBulkDeleteConfirmIds(null)}
        title={t("documents.deleteMultipleTitle")}
        description={t("documents.deleteMultipleDescription").replace("{count}", String(bulkDeleteConfirmIds?.length ?? 0))}
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={confirmBulkDelete}
      />
    </div>
  );
}
