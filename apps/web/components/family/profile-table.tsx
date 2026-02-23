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
import { getAvatarUrl } from "@/lib/utils/avatar";
import { useLocale } from "@/components/providers/locale-provider";

type ProfileType = Profile | ProfileWithStats;

type TranslateFunction = (key: string, params?: Record<string, string>) => string;

interface ProfileTableProps {
  profiles: ProfileWithStats[];
  activeProfileId: string | null;
  onEdit?: (profile: ProfileType) => void;
}

function ProfileTableRow({
  profile,
  isActive,
  isOwner,
  onEdit,
  t,
}: {
  profile: ProfileWithStats;
  isActive: boolean;
  isOwner: boolean;
  onEdit?: (profile: ProfileType) => void;
  t: TranslateFunction;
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
        toast.success(t("familyTable.toast.switched", { name: profile.first_name }));
      } else {
        toast.error(result.error?._form?.[0] ?? t("familyTable.toast.switchFailed"));
      }
    } catch {
      toast.error(t("familyTable.toast.error"));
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
    setIsDeleting(true);
    try {
      const result = await deleteProfile(profile.id);
      if (result.success) {
        toast.success(t("familyTable.toast.deleted"));
        setShowDeleteDialog(false);
      } else {
        toast.error(result.error?._form?.[0] ?? t("familyTable.toast.deleteFailed"));
      }
    } catch {
      toast.error(t("familyTable.toast.error"));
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
                    <IconCheck className="me-1 h-3 w-3" />
                    {t("familyTable.active")}
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </TableCell>

        {/* Relationship */}
        <TableCell>
          {isOwner ? (
            <Badge variant="secondary" className="text-xs">{t("familyTable.relationships.owner")}</Badge>
          ) : (
            <span className="text-muted-foreground">
              {profile.relationship ? t(`familyTable.relationships.${profile.relationship}`) : ""}
            </span>
          )}
        </TableCell>

        {/* Stats */}
        <TableCell>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1 text-muted-foreground" title={t("nav.documents")}>
              <IconFileText className="h-4 w-4" />
              <span className="text-sm">{profile.documentsCount}</span>
            </div>
            <div className="flex items-center gap-1 text-muted-foreground" title={t("nav.imaging")}>
              <IconPhoto className="h-4 w-4" />
              <span className="text-sm">{profile.imagingStudiesCount}</span>
            </div>
            <div className="flex items-center gap-1 text-muted-foreground" title={t("nav.medications")}>
              <IconPill className="h-4 w-4" />
              <span className="text-sm">{profile.medicationsCount}</span>
            </div>
          </div>
        </TableCell>

        {/* Actions */}
        <TableCell className="text-end">
          <div className="flex items-center justify-end gap-2">
            {!isActive && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleSwitch}
                disabled={isSwitching}
              >
                <IconSwitchHorizontal className="me-1 h-4 w-4" />
                {t("familyTable.switch")}
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <IconDotsVertical className="h-4 w-4" />
                  <span className="sr-only">{t("familyTable.openMenu")}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onEdit?.(profile)}>
                  <IconPencil className="me-2 h-4 w-4" />
                  {t("cardActions.edit")}
                </DropdownMenuItem>
                {!isOwner && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={handleDeleteClick}
                      disabled={isDeleting}
                      className="text-destructive focus:text-destructive"
                    >
                      <IconTrash className="me-2 h-4 w-4" />
                      {t("cardActions.delete")}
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
            <AlertDialogTitle>{t("familyTable.deleteProfile.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("familyTable.deleteProfile.description", { name: profile.first_name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>{t("familyTable.deleteProfile.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? t("familyTable.deleteProfile.deleting") : t("familyTable.deleteProfile.confirm")}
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
  const { t } = useLocale();

  return (
    <div className="rounded-md border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("familyTable.columns.name")}</TableHead>
            <TableHead>{t("familyTable.columns.relationship")}</TableHead>
            <TableHead>{t("familyTable.columns.records")}</TableHead>
            <TableHead className="text-end">{t("familyTable.columns.actions")}</TableHead>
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
              t={t}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
