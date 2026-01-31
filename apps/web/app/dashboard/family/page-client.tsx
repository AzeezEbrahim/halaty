"use client";

import * as React from "react";
import { IconUsers, IconPlus } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { ProfileCard } from "@/components/family/profile-card";
import { ProfileDialog } from "@/components/family/profile-dialog";
import { EmptyState } from "@/components/empty-state";
import type { Profile, ProfileWithStats } from "@/lib/queries/profile";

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
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingProfile, setEditingProfile] = React.useState<ProfileWithStats | null>(null);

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
        <Button onClick={handleAddNew}>
          <IconPlus className="mr-2 h-4 w-4" />
          Add Family Member
        </Button>
      </div>

      {/* Profiles Grid */}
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
