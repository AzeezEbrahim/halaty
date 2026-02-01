"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  IconDotsVertical,
  IconPencil,
  IconTrash,
  IconCheck,
  IconSwitchHorizontal,
  IconFileText,
  IconPhoto,
  IconPill,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import type { Profile, ProfileWithStats } from "@/lib/queries/profile";
import { switchProfile, deleteProfile } from "@/lib/actions/profile";
import { getAvatarUrl, getInitials } from "@/lib/utils/avatar";

type ProfileType = Profile | ProfileWithStats;

interface ProfileTableProps {
  profiles: ProfileWithStats[];
  activeProfileId: string | null;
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

function ProfileTableRow({
  profile,
  isActive,
  isOwner,
  onEdit,
}: {
  profile: ProfileWithStats;
  isActive: boolean;
  isOwner: boolean;
  onEdit?: (profile: ProfileType) => void;
}) {
  const [isSwitching, setIsSwitching] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = React.useState(false);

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

  const handleDeleteClick = () => {
    if (isOwner) {
      toast.error("Cannot delete the owner profile");
      return;
    }
    setShowDeleteDialog(true);
  };

  const handleDeleteConfirm = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteProfile(profile.id);
      if (result.success) {
        toast.success("Profile deleted successfully");
        setShowDeleteDialog(false);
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
  const avatarUrl = getAvatarUrl(profile.avatar_url, profile.id);

  return (
    <>
      <TableRow className={isActive ? "bg-primary/5" : undefined}>
        {/* Avatar & Name */}
        <TableCell>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full overflow-hidden bg-muted shrink-0">
              <img
                src={avatarUrl}
                alt={fullName}
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <div className="font-medium flex items-center gap-2">
                {fullName}
                {isActive && (
                  <Badge variant="default" className="text-xs">
                    <IconCheck className="mr-1 h-3 w-3" />
                    Active
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </TableCell>

        {/* Relationship */}
        <TableCell>
          {isOwner ? (
            <Badge variant="secondary" className="text-xs">Owner</Badge>
          ) : (
            <span className="text-muted-foreground">{formatRelationship(profile.relationship)}</span>
          )}
        </TableCell>

        {/* Stats */}
        <TableCell>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1 text-muted-foreground" title="Documents">
              <IconFileText className="h-4 w-4" />
              <span className="text-sm">{profile.documentsCount}</span>
            </div>
            <div className="flex items-center gap-1 text-muted-foreground" title="Imaging Studies">
              <IconPhoto className="h-4 w-4" />
              <span className="text-sm">{profile.imagingStudiesCount}</span>
            </div>
            <div className="flex items-center gap-1 text-muted-foreground" title="Medications">
              <IconPill className="h-4 w-4" />
              <span className="text-sm">{profile.medicationsCount}</span>
            </div>
          </div>
        </TableCell>

        {/* Actions */}
        <TableCell className="text-right">
          <div className="flex items-center justify-end gap-2">
            {!isActive && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleSwitch}
                disabled={isSwitching}
              >
                <IconSwitchHorizontal className="mr-1 h-4 w-4" />
                Switch
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <IconDotsVertical className="h-4 w-4" />
                  <span className="sr-only">Open menu</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onEdit?.(profile)}>
                  <IconPencil className="mr-2 h-4 w-4" />
                  Edit
                </DropdownMenuItem>
                {!isOwner && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={handleDeleteClick}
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
        </TableCell>
      </TableRow>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Profile</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete {profile.first_name}&apos;s profile? This will
              delete all associated records including documents, imaging studies, and
              medications. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? "Deleting..." : "Delete Profile"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function ProfileTable({
  profiles,
  activeProfileId,
  onEdit,
}: ProfileTableProps) {
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Relationship</TableHead>
            <TableHead>Records</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {profiles.map((profile) => (
            <ProfileTableRow
              key={profile.id}
              profile={profile}
              isActive={profile.id === activeProfileId}
              isOwner={profile.profile_type === "owner"}
              onEdit={onEdit}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
