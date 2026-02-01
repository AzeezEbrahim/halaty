"use client";

import * as React from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { IconUsers, IconPlus, IconLayoutGrid, IconList } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { ToggleGroup, ToggleGroupItem } from "@workspace/ui/components/toggle-group";
import { ProfileCard } from "@/components/family/profile-card";
import { ProfileTable } from "@/components/family/profile-table";
import { ProfileDialog } from "@/components/family/profile-dialog";
import { EmptyState } from "@/components/empty-state";
import type { Profile, ProfileWithStats } from "@/lib/queries/profile";

const VIEW_MODE_KEY = "halaty:family:view-mode";

// Read localStorage safely (returns null during SSR)
function getInitialViewMode(): "grid" | "list" {
  if (typeof window === "undefined") return "list";
  const saved = localStorage.getItem(VIEW_MODE_KEY);
  return saved === "grid" ? "grid" : "list";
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
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingProfile, setEditingProfile] = React.useState<ProfileWithStats | null>(null);
  const [viewMode, setViewMode] = React.useState<"grid" | "list" | null>(null);

  // Handle ?add=true query param from navbar redirect
  React.useEffect(() => {
    if (searchParams.get("add") === "true") {
      setEditingProfile(null);
      setDialogOpen(true);
      // Clean up the URL
      router.replace("/dashboard/family", { scroll: false });
    }
  }, [searchParams, router]);

  // Load view mode from localStorage on mount (only once)
  React.useEffect(() => {
    setViewMode(getInitialViewMode());
  }, []);

  // Persist view mode to localStorage when it changes
  React.useEffect(() => {
    if (viewMode) {
      localStorage.setItem(VIEW_MODE_KEY, viewMode);
    }
  }, [viewMode]);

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
          title="No profiles yet"
          description="Create your first profile to start managing health records for yourself or family members."
          action={{
            label: "Create Profile",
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <IconUsers className="h-6 w-6" />
            Family Profiles
          </h1>
          <p className="text-muted-foreground">
            Manage health records for yourself and family members
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ToggleGroup
            type="single"
            value={viewMode ?? "list"}
            onValueChange={(value) => {
              if (value === "grid" || value === "list") {
                setViewMode(value);
              }
            }}
            className="border rounded-md"
          >
            <ToggleGroupItem value="grid" aria-label="Grid view" className="h-9 px-3">
              <IconLayoutGrid className="h-4 w-4" />
            </ToggleGroupItem>
            <ToggleGroupItem value="list" aria-label="List view" className="h-9 px-3">
              <IconList className="h-4 w-4" />
            </ToggleGroupItem>
          </ToggleGroup>
          <Button onClick={handleAddNew}>
            <IconPlus className="mr-2 h-4 w-4" />
            Add Family Member
          </Button>
        </div>
      </div>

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
