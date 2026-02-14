"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { IconUsers, IconPlus } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { ProfileCard } from "@/components/family/profile-card";
import { ProfileTable } from "@/components/family/profile-table";
import { ProfileDialog } from "@/components/family/profile-dialog";
import { EmptyState } from "@/components/empty-state";
import { ViewToggle, type ViewMode } from "@/components/view-toggle";
import type { Profile, ProfileWithStats } from "@/lib/queries/profile";
import { STORAGE_KEYS } from "@/lib/constants/storage-keys";
import { useLocale } from "@/components/providers/locale-provider";
import { InlineLimitBanner } from "@/components/banners/inline-limit-banner";
import { useOverLimit } from "@/components/providers/over-limit-provider";

const VIEW_MODE_KEY = STORAGE_KEYS.FAMILY_VIEW_MODE;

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

interface FamilyPageClientProps {
  profiles: ProfileWithStats[];
  activeProfileId: string | null;
  userId: string;
}

export function FamilyPageClient({
  profiles,
  activeProfileId,
  userId,
}: FamilyPageClientProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t } = useLocale();
  const { overLimitStatus } = useOverLimit();

  const isProfileLimitReached = overLimitStatus?.profiles.isOver ?? false;
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingProfile, setEditingProfile] = React.useState<ProfileWithStats | null>(null);
  const [viewMode, setViewMode] = React.useState<ViewMode | null>(null);

  // Handle ?add=true query param from navbar redirect
  React.useEffect(() => {
    if (searchParams.get("add") === "true") {
      setEditingProfile(null);
      setDialogOpen(true);
      // Clean up the URL
      router.replace("/dashboard/family", { scroll: false });
    }
  }, [searchParams, router]);

  // Load view mode from localStorage on mount
  React.useEffect(() => {
    setViewMode(loadViewMode());
  }, []);

  // Handle view mode change
  const handleViewModeChange = React.useCallback((mode: ViewMode) => {
    setViewMode(mode);
    saveViewMode(mode);
  }, []);

  const handleEdit = (profile: Profile | ProfileWithStats) => {
    // We know we're passing ProfileWithStats from the page
    setEditingProfile(profile as ProfileWithStats);
    setDialogOpen(true);
  };

  const handleDialogClose = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setEditingProfile(null);
    }
  };

  const handleAddNew = () => {
    setEditingProfile(null);
    setDialogOpen(true);
  };

  if (profiles.length === 0) {
    return (
      <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
        <EmptyState
          icon={<IconUsers className="h-12 w-12" />}
          title={t("family.noProfiles")}
          description={t("family.noProfilesDescription")}
          action={{
            label: t("family.createProfile"),
            onClick: handleAddNew,
          }}
        />
        <ProfileDialog
          userId={userId}
          profile={null}
          open={dialogOpen}
          onOpenChange={handleDialogClose}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Over-limit banner */}
      {isProfileLimitReached && overLimitStatus && (
        <InlineLimitBanner
          title={t("overLimit.profiles.title")}
          description={t("overLimit.profiles.description")
            .replace("{current}", String(overLimitStatus.profiles.current))
            .replace("{max}", String(overLimitStatus.profiles.max))}
        />
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t("family.title")}</h1>
          <p className="text-muted-foreground">
            {t("family.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {viewMode && (
            <ViewToggle view={viewMode} onViewChange={handleViewModeChange} />
          )}
          <Button onClick={handleAddNew} className="gap-2" disabled={isProfileLimitReached}>
            <IconPlus className="h-4 w-4" />
            {t("family.addMember")}
          </Button>
        </div>
      </div>

      {/* Count */}
      <p className="text-sm text-muted-foreground">
        {profiles.length === 1
          ? t("family.profileCount").replace("{count}", "1")
          : t("family.profileCountPlural").replace("{count}", String(profiles.length))}
      </p>

      {/* Profiles Grid/List */}
      {!viewMode ? null : viewMode === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {profiles.map((profile) => (
            <ProfileCard
              key={profile.id}
              profile={profile}
              isActive={profile.id === activeProfileId}
              isOwner={profile.profile_type === "owner"}
              onEdit={handleEdit}
            />
          ))}
        </div>
      ) : (
        <ProfileTable
          profiles={profiles}
          activeProfileId={activeProfileId}
          onEdit={handleEdit}
        />
      )}

      {/* Add/Edit Dialog */}
      <ProfileDialog
        userId={userId}
        profile={editingProfile}
        open={dialogOpen}
        onOpenChange={handleDialogClose}
      />
    </div>
  );
}
