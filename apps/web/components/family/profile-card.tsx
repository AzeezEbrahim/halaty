"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  IconDotsVertical,
  IconPencil,
  IconTrash,
  IconCheck,
  IconSwitchHorizontal,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent } from "@workspace/ui/components/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { cn } from "@workspace/ui/lib/utils";
import type { Profile, ProfileWithStats } from "@/lib/queries/profile";
import { switchProfile, deleteProfile } from "@/lib/actions/profile";
import { getAvatarUrl, getInitials } from "@/lib/utils/avatar";

type ProfileType = Profile | ProfileWithStats;

interface ProfileCardProps {
  profile: ProfileType;
  isActive?: boolean;
  isOwner?: boolean;
  onEdit?: (profile: ProfileType) => void;
}

// Helper to format relationship
function formatRelationship(relationship: string | null): string {
  if (!relationship) return "";
  return relationship.charAt(0).toUpperCase() + relationship.slice(1).replace("_", " ");
}

// Type guard to check if profile has stats
function hasStats(profile: Profile | ProfileWithStats): profile is ProfileWithStats {
  return "documentsCount" in profile;
}

export function ProfileCard({
  profile,
  isActive = false,
  isOwner = false,
  onEdit,
}: ProfileCardProps) {
  const [isSwitching, setIsSwitching] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const handleSwitch = async () => {
    if (isActive) return;

    setIsSwitching(true);
    try {
      const result = await switchProfile(profile.id);
      if (result.success) {
        toast.success(`Switched to ${profile.first_name}'s profile`);
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to switch profile");
      }
    } catch {
      toast.error("An error occurred");
    } finally {
      setIsSwitching(false);
    }
  };

  const handleDelete = async () => {
    if (isOwner) {
      toast.error("Cannot delete the owner profile");
      return;
    }

    if (!confirm(`Are you sure you want to delete ${profile.first_name}'s profile? This will delete all associated records and cannot be undone.`)) {
      return;
    }

    setIsDeleting(true);
    try {
      const result = await deleteProfile(profile.id);
      if (result.success) {
        toast.success("Profile deleted successfully");
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to delete profile");
      }
    } catch {
      toast.error("An error occurred while deleting");
    } finally {
      setIsDeleting(false);
    }
  };

  const fullName = `${profile.first_name} ${profile.last_name ?? ""}`.trim();
  const initials = getInitials(profile.first_name, profile.last_name);
  const avatarUrl = getAvatarUrl(profile.avatar_url, profile.id);

  return (
    <Card className={cn("group", isActive && "ring-2 ring-primary")}>
      <CardContent className="p-4">
        {/* Header with avatar and menu */}
        <div className="flex items-start justify-between mb-3">
          {/* Avatar - uses DiceBear Lorelei as fallback */}
          <div className="h-14 w-14 rounded-full overflow-hidden bg-muted">
            <img
              src={avatarUrl}
              alt={fullName}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex items-center gap-1">
            {isActive && (
              <Badge variant="default" className="text-xs">
                <IconCheck className="mr-1 h-3 w-3" />
                Active
              </Badge>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <IconDotsVertical className="h-4 w-4" />
                  <span className="sr-only">Open menu</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {!isActive && (
                  <DropdownMenuItem onClick={handleSwitch} disabled={isSwitching}>
                    <IconSwitchHorizontal className="mr-2 h-4 w-4" />
                    Switch to Profile
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => onEdit?.(profile)}>
                  <IconPencil className="mr-2 h-4 w-4" />
                  Edit
                </DropdownMenuItem>
                {!isOwner && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={handleDelete}
                      disabled={isDeleting}
                      className="text-destructive focus:text-destructive"
                    >
                      <IconTrash className="mr-2 h-4 w-4" />
                      Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Name and relationship */}
        <div className="mb-3">
          <h3 className="font-medium">{fullName}</h3>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {isOwner ? (
              <Badge variant="secondary" className="text-xs">Owner</Badge>
            ) : (
              formatRelationship(profile.relationship)
            )}
          </div>
        </div>

        {/* Stats (if available) */}
        {hasStats(profile) && (
          <div className="grid grid-cols-3 gap-2 pt-3 border-t text-center text-sm">
            <div>
              <div className="font-medium">{profile.documentsCount}</div>
              <div className="text-xs text-muted-foreground">Docs</div>
            </div>
            <div>
              <div className="font-medium">{profile.imagingStudiesCount}</div>
              <div className="text-xs text-muted-foreground">Imaging</div>
            </div>
            <div>
              <div className="font-medium">{profile.medicationsCount}</div>
              <div className="text-xs text-muted-foreground">Meds</div>
            </div>
          </div>
        )}

        {/* Switch button for non-active profiles */}
        {!isActive && (
          <Button
            variant="outline"
            size="sm"
            className="w-full mt-3"
            onClick={handleSwitch}
            disabled={isSwitching}
          >
            <IconSwitchHorizontal className="mr-2 h-4 w-4" />
            {isSwitching ? "Switching..." : "Switch to Profile"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
