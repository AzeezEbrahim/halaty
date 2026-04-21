"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  IconPlus,
  IconShare,
  IconLink,
  IconClock,
} from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import { DatePicker } from "@workspace/ui/components/date-picker";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ListToolbar } from "@/components/list-toolbar";
import { SharesDataTable } from "@/components/shares/shares-data-table";
import { revokeShare, deleteShare, regenerateShareLink } from "@/lib/actions/shares";
import { trackEvent } from "@/lib/analytics";
import type { ShareWithCaseStudy, ShareStats } from "@/lib/queries/shares";
import type { CaseStudyWithShareInfo } from "@/lib/queries/case-studies";
import { SHARE_STATUS_TABS } from "@/lib/constants/shares";
import { useLocale } from "@/components/providers/locale-provider";

interface SharesPageClientProps {
  shares: ShareWithCaseStudy[];
  stats: ShareStats;
  caseStudies: CaseStudyWithShareInfo[];
  authUserId: string;
}

export function SharesPageClient({
  shares,
  stats,
  caseStudies,
  authUserId,
}: SharesPageClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t } = useLocale();
  // State
  const [isRevoking, setIsRevoking] = React.useState<string | null>(null);
  const [isDeleting, setIsDeleting] = React.useState<string | null>(null);
  const [isRegenerating, setIsRegenerating] = React.useState<string | null>(null);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  // Bulk delete state
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = React.useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = React.useState(false);

  // Confirmation dialogs
  const [revokeConfirmId, setRevokeConfirmId] = React.useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = React.useState<string | null>(null);
  const [regenerateConfirmId, setRegenerateConfirmId] = React.useState<string | null>(null);

  // Filter state from URL
  const search = searchParams.get("search") ?? "";
  const status = searchParams.get("status") ?? "all";
  const caseStudyId = searchParams.get("caseStudyId") ?? "all";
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
    if (caseStudyId !== "all") count++;
    if (dateFrom) count++;
    if (dateTo) count++;
    return count;
  }, [caseStudyId, dateFrom, dateTo]);

  // Check if any filters are active
  const hasActiveFilters = Boolean(search) || status !== "all" || activeAdvancedFilterCount > 0;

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

  // Handle advanced filter changes
  const handleAdvancedFilterChange = React.useCallback(
    (key: string, value: string) => {
      switch (key) {
        case "caseStudyId":
          updateFilters({ caseStudyId: value || null });
          break;
        case "dateFrom":
          setLocalDateFrom(value);
          updateFilters({ dateFrom: value || null });
          break;
        case "dateTo":
          setLocalDateTo(value);
          updateFilters({ dateTo: value || null });
          break;
      }
    },
    [updateFilters]
  );

  // Clear all filters
  const handleClearFilters = React.useCallback(() => {
    router.push(pathname);
  }, [router, pathname]);

  // Translation map for share status filter labels
  const shareStatusLabels: Record<string, string> = React.useMemo(() => ({
    all: t("shares.filter.all"),
    active: t("shares.filter.active"),
    expired: t("shares.filter.expired"),
    revoked: t("shares.filter.revoked"),
  }), [t]);

  // Memoize primary filter to prevent unnecessary re-renders
  const primaryFilterConfig = React.useMemo(() => ({
    value: status,
    options: SHARE_STATUS_TABS.map((tab) => ({
      ...tab,
      label: shareStatusLabels[tab.value] ?? tab.label,
    })),
    placeholder: t("shares.filter.status"),
    onChange: handleStatusChange,
  }), [status, handleStatusChange, t, shareStatusLabels]);

  const handleRevoke = (id: string) => {
    setRevokeConfirmId(id);
  };

  const confirmRevoke = async () => {
    if (!revokeConfirmId) return;

    setIsRevoking(revokeConfirmId);
    try {
      const result = await revokeShare(revokeConfirmId);
      if (result.success) {
        toast.success(t("shares.revokeSuccess"));
        trackEvent("share_revoked", { share_id: revokeConfirmId });
        router.refresh();
      } else {
        toast.error(result.error?._form?.[0] ?? t("shares.revokeFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsRevoking(null);
    }
  };

  const handleDelete = (id: string) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = async () => {
    if (!deleteConfirmId) return;

    setIsDeleting(deleteConfirmId);
    try {
      const result = await deleteShare(deleteConfirmId);
      if (result.success) {
        toast.success(t("shares.deleteSuccess"));
        trackEvent("share_deleted", { share_id: deleteConfirmId });
        router.refresh();
      } else {
        toast.error(result.error?._form?.[0] ?? t("shares.deleteFailed"));
      }
    } catch {
      toast.error(t("errors.deleteError"));
    } finally {
      setIsDeleting(null);
    }
  };

  const handleCopyLink = (shortCode: string) => {
    const link = `${window.location.origin}/share/${shortCode}`;
    navigator.clipboard.writeText(link);
    toast.success(t("shares.linkCopied"));
    trackEvent("share_link_copied");
  };

  const handleRegenerate = (id: string) => {
    setRegenerateConfirmId(id);
  };

  const confirmRegenerate = async () => {
    if (!regenerateConfirmId) return;

    setIsRegenerating(regenerateConfirmId);
    try {
      const result = await regenerateShareLink(regenerateConfirmId);
      if (result.success) {
        toast.success(t("shares.regenerateSuccess"));
        trackEvent("share_regenerated", { share_id: regenerateConfirmId });
        router.refresh();
      } else {
        toast.error(result.error?._form?.[0] ?? t("shares.regenerateFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsRegenerating(null);
    }
  };

  const handleClearSelection = React.useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const handleBulkDeleteClick = React.useCallback(() => {
    if (selectedIds.size > 0) {
      setBulkDeleteConfirm(true);
    }
  }, [selectedIds]);

  const confirmBulkDelete = async () => {
    setIsBulkDeleting(true);
    try {
      let successCount = 0;
      for (const id of selectedIds) {
        const result = await deleteShare(id);
        if (result.success) successCount++;
      }
      if (successCount > 0) {
        toast.success(t("shares.bulkDeleteSuccess").replace("{count}", String(successCount)));
        trackEvent("shares_bulk_deleted", { count: successCount });
        setSelectedIds(new Set());
        router.refresh();
      }
      if (successCount < selectedIds.size) {
        toast.error(t("shares.deleteFailed"));
      }
    } catch {
      toast.error(t("errors.deleteError"));
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // Suppress unused variable warning - authUserId may be used in future
  void authUserId;

  return (
    <div className="relative flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("shares.title")}</h1>
          <p className="text-muted-foreground">
            {t("shares.subtitle")}
          </p>
        </div>
        <Button asChild className="gap-2">
          <Link href="/dashboard/shares/new">
            <IconPlus className="h-4 w-4" />
            {t("shares.create")}
          </Link>
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("shares.stats.totalShares")}
            </CardTitle>
            <IconShare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("shares.stats.active")}
            </CardTitle>
            <IconLink className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.active}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {t("shares.stats.expired")}
            </CardTitle>
            <IconClock className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.expired}</div>
          </CardContent>
        </Card>
      </div>

      {/* Toolbar with search and filters */}
      <ListToolbar
        searchPlaceholder={t("shares.searchPlaceholder")}
        searchValue={search}
        onSearchChange={handleSearchChange}
        primaryFilter={primaryFilterConfig}
        advancedFilters={
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="caseStudyFilter">{t("shares.filter.caseStudy")}</Label>
              <Select
                value={caseStudyId}
                onValueChange={(value) => handleAdvancedFilterChange("caseStudyId", value)}
              >
                <SelectTrigger id="caseStudyFilter">
                  <SelectValue placeholder={t("shares.filter.allCaseStudies")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("shares.filter.allCaseStudies")}</SelectItem>
                  {caseStudies.map((cs) => (
                    <SelectItem key={cs.id} value={cs.id}>
                      {cs.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="dateFrom">{t("shares.filter.createdFrom")}</Label>
              <DatePicker
                id="dateFrom"
                value={localDateFrom}
                onChange={(value) => handleAdvancedFilterChange("dateFrom", value)}
                placeholder={t("common.from")}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="dateTo">{t("shares.filter.createdTo")}</Label>
              <DatePicker
                id="dateTo"
                value={localDateTo}
                onChange={(value) => handleAdvancedFilterChange("dateTo", value)}
                placeholder={t("common.to")}
              />
            </div>
          </div>
        }
        advancedFiltersTitle={t("shares.filter.additionalFilters")}
        advancedFiltersDescription={t("shares.filter.filterDescription")}
        activeAdvancedFilterCount={activeAdvancedFilterCount}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
        viewMode="list"
        onViewModeChange={() => {}}
        hideViewToggle
        selectedCount={selectedIds.size}
        onClearSelection={handleClearSelection}
        onBulkDelete={handleBulkDeleteClick}
      />

      {/* Shares Data Table */}
      <SharesDataTable
        shares={shares}
        onRevoke={handleRevoke}
        onDelete={handleDelete}
        onCopyLink={handleCopyLink}
        onRegenerate={handleRegenerate}
        isRevoking={isRevoking}
        isDeleting={isDeleting}
        isRegenerating={isRegenerating}
        selectedIds={Array.from(selectedIds)}
        onSelectionChange={(ids) => setSelectedIds(new Set(ids))}
      />

      {/* Revoke Confirmation Dialog */}
      <ConfirmDialog
        open={!!revokeConfirmId}
        onOpenChange={(open) => !open && setRevokeConfirmId(null)}
        title={t("shares.revokeTitle")}
        description={t("shares.revokeDescription")}
        confirmLabel={t("shares.revoke")}
        variant="destructive"
        onConfirm={confirmRevoke}
        isLoading={!!isRevoking}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={!!deleteConfirmId}
        onOpenChange={(open) => !open && setDeleteConfirmId(null)}
        title={t("shares.deleteTitle")}
        description={t("shares.deleteDescription")}
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={confirmDelete}
        isLoading={!!isDeleting}
      />

      {/* Bulk Delete Confirmation Dialog */}
      <ConfirmDialog
        open={bulkDeleteConfirm}
        onOpenChange={(open) => !open && setBulkDeleteConfirm(false)}
        title={t("shares.deleteTitle")}
        description={t("shares.bulkDeleteDescription").replace("{count}", String(selectedIds.size))}
        confirmLabel={t("common.delete")}
        variant="destructive"
        onConfirm={confirmBulkDelete}
        isLoading={isBulkDeleting}
      />

      {/* Regenerate Confirmation Dialog */}
      <ConfirmDialog
        open={!!regenerateConfirmId}
        onOpenChange={(open) => !open && setRegenerateConfirmId(null)}
        title={t("shares.regenerateTitle")}
        description={t("shares.regenerateDesc")}
        confirmLabel={t("shares.regenerate")}
        variant="destructive"
        onConfirm={confirmRegenerate}
        isLoading={!!isRegenerating}
      />
    </div>
  );
}
