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
import { SharesList } from "@/components/shares/shares-list";
import { revokeShare, deleteShare } from "@/lib/actions/shares";
import { trackEvent } from "@/lib/analytics";
import type { ShareWithCaseStudy, ShareStats } from "@/lib/queries/shares";
import type { CaseStudyWithShareInfo } from "@/lib/queries/case-studies";
import { SHARE_STATUS_TABS } from "@/lib/constants/shares";
import type { ViewMode } from "@/components/view-toggle";
import { STORAGE_KEYS } from "@/lib/constants/storage-keys";
import { useLocale } from "@/components/providers/locale-provider";
import { InlineLimitBanner } from "@/components/banners/inline-limit-banner";
import { useOverLimit } from "@/components/providers/over-limit-provider";

const VIEW_MODE_KEY = STORAGE_KEYS.SHARES_VIEW_MODE;
const COLUMN_SETTINGS_KEY = STORAGE_KEYS.SHARES_COLUMN_SETTINGS;

export interface ShareGridViewSettings {
  showCaseStudy: boolean;
  showStatus: boolean;
  showExpiration: boolean;
  showCreatedDate: boolean;
}

export const defaultGridViewSettings: ShareGridViewSettings = {
  showCaseStudy: true,
  showStatus: true,
  showExpiration: true,
  showCreatedDate: true,
};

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

function loadColumnSettings(): ShareGridViewSettings {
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

// Reserved for column settings functionality
function _saveColumnSettings(settings: ShareGridViewSettings) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(COLUMN_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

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
  const { t, locale } = useLocale();
  const { overLimitStatus } = useOverLimit();

  const isShareLimitReached = overLimitStatus?.shares.isOver ?? false;

  // Build share limit banner description with grace period info
  const shareLimitDescription = React.useMemo(() => {
    if (!isShareLimitReached || !overLimitStatus) return "";
    let desc = t("overLimit.shares.description")
      .replace("{current}", String(overLimitStatus.shares.current))
      .replace("{max}", String(overLimitStatus.shares.max));
    if (overLimitStatus.shares.gracePeriodEnd) {
      const dateStr = overLimitStatus.shares.gracePeriodEnd.toLocaleDateString(
        locale === "ar" ? "ar-SA-u-nu-latn" : "en-US",
        { month: "short", day: "numeric", year: "numeric" }
      );
      if (overLimitStatus.shares.isGracePeriodActive) {
        desc += " " + t("overLimit.shares.gracePeriod").replace("{date}", dateStr);
      } else {
        desc += " " + t("overLimit.shares.gracePeriodExpired");
      }
    }
    return desc;
  }, [isShareLimitReached, overLimitStatus, t, locale]);

  // State
  const [isRevoking, setIsRevoking] = React.useState<string | null>(null);
  const [isDeleting, setIsDeleting] = React.useState<string | null>(null);

  // Confirmation dialogs
  const [revokeConfirmId, setRevokeConfirmId] = React.useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = React.useState<string | null>(null);

  // View mode state
  const [viewMode, setViewMode] = React.useState<ViewMode | null>(null);

  // Column settings state
  const [columnSettings, setColumnSettings] = React.useState<ShareGridViewSettings>(defaultGridViewSettings);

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

  // Load view mode and column settings from localStorage on mount
  React.useEffect(() => {
    setViewMode(loadViewMode());
    setColumnSettings(loadColumnSettings());
  }, []);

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

  // Handle view mode change
  const handleViewModeChange = React.useCallback((mode: ViewMode) => {
    setViewMode(mode);
    saveViewMode(mode);
  }, []);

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

  // Suppress unused variable warning - authUserId may be used in future
  void authUserId;

  return (
    <div className="relative flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Over-limit banner with grace period info */}
      {isShareLimitReached && (
        <InlineLimitBanner
          title={t("overLimit.shares.title")}
          description={shareLimitDescription}
        />
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("shares.title")}</h1>
          <p className="text-muted-foreground">
            {t("shares.subtitle")}
          </p>
        </div>
        {isShareLimitReached ? (
          <Button disabled className="gap-2">
            <IconPlus className="h-4 w-4" />
            {t("shares.create")}
          </Button>
        ) : (
          <Button asChild className="gap-2">
            <Link href="/dashboard/shares/new">
              <IconPlus className="h-4 w-4" />
              {t("shares.create")}
            </Link>
          </Button>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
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

      {/* Toolbar with search, filters, and view toggle */}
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
        viewMode={viewMode ?? "list"}
        onViewModeChange={handleViewModeChange}
      />

      {/* Shares List */}
      <SharesList
        shares={shares}
        viewMode={viewMode ?? "list"}
        gridSettings={columnSettings}
        onRevoke={handleRevoke}
        onDelete={handleDelete}
        onCopyLink={handleCopyLink}
        isRevoking={isRevoking}
        isDeleting={isDeleting}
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
    </div>
  );
}
