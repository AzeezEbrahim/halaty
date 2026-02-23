"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  IconDotsVertical,
  IconPencil,
  IconTrash,
  IconCheck,
  IconSwitchHorizontal,
  IconFolder,
  IconRadioactive,
  IconPill,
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
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { Profile, ProfileWithStats } from "@/lib/queries/profile";
import { switchProfile, deleteProfile } from "@/lib/actions/profile";
import { getAvatarUrl } from "@/lib/utils/avatar";
import { useLocale } from "@/components/providers/locale-provider";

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
  if (relationship === "self") return "Owner";
  const labels: Record<string, string> = {
    spouse: "Spouse",
    child: "Child",
    parent: "Parent",
    sibling: "Sibling",
    other: "Family Member",
  };
  return labels[relationship] ?? relationship.charAt(0).toUpperCase() + relationship.slice(1).replace("_", " ");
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
  const { t } = useLocale();
  const [isSwitching, setIsSwitching] = React.useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = React.useState(false);

  const handleSwitch = async () => {
    if (isActive) return;

    setIsSwitching(true);
    try {
      const result = await switchProfile(profile.id);
      if (result.success) {
        toast.success(t("familyTable.toast.switched").replace("{name}", profile.first_name ?? ""));
      } else {
        toast.error(result.error?._form?.[0] ?? t("familyTable.toast.switchFailed"));
      }
    } catch {
      toast.error(t("familyTable.toast.switchFailed"));
    } finally {
      setIsSwitching(false);
    }
  };

  const handleDeleteClick = () => {
    if (isOwner) {
      toast.error(t("familyTable.toast.cannotDeleteOwner"));
      return;
    }
    setShowDeleteDialog(true);
  };

  const handleDeleteConfirm = async () => {
    const result = await deleteProfile(profile.id);
    if (result.success) {
      toast.success(t("familyTable.toast.deleted"));
    } else {
      toast.error(result.error?._form?.[0] ?? t("familyTable.toast.deleteFailed"));
    }
  };

  const fullName = `${profile.first_name} ${profile.last_name ?? ""}`.trim();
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
                <IconCheck className="me-1 h-3 w-3" />
                Active
              </Badge>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                >
                  <IconDotsVertical className="h-4 w-4" />
                  <span className="sr-only">Open menu</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onEdit?.(profile)}>
                  <IconPencil className="me-2 h-4 w-4" />
                  Edit
                </DropdownMenuItem>
                {!isOwner && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={handleDeleteClick}
                      className="text-destructive focus:text-destructive"
                    >
                      <IconTrash className="me-2 h-4 w-4" />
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
            <div className="flex flex-col items-center gap-1" title="Documents">
              <IconFolder className="h-4 w-4 text-muted-foreground" />
              <div className="font-medium">{profile.documentsCount}</div>
              <div className="text-xs text-muted-foreground">Docs</div>
            </div>
            <div className="flex flex-col items-center gap-1" title="Imaging Studies">
              <IconRadioactive className="h-4 w-4 text-muted-foreground" />
              <div className="font-medium">{profile.imagingStudiesCount}</div>
              <div className="text-xs text-muted-foreground">Imaging</div>
            </div>
            <div className="flex flex-col items-center gap-1" title="Medications">
              <IconPill className="h-4 w-4 text-muted-foreground" />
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
            <IconSwitchHorizontal className="me-2 h-4 w-4" />
            {isSwitching ? "Switching..." : "Switch to Profile"}
          </Button>
        )}
      </CardContent>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        title="Delete Profile"
        description={`Are you sure you want to delete ${profile.first_name}'s profile? This will delete all associated records including documents, imaging studies, and medications. This action cannot be undone.`}
        confirmLabel="Delete Profile"
        variant="destructive"
        onConfirm={handleDeleteConfirm}
      />
    </Card>
  );
}
