"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type RowSelectionState,
  type PaginationState,
} from "@tanstack/react-table";
import {
  IconArrowUp,
  IconArrowDown,
  IconArrowsUpDown,
  IconPencil,
  IconTrash,
  IconCheck,
  IconSwitchHorizontal,
  IconFolder,
  IconRadioactive,
  IconPill,
  IconMicrophone,
  IconPresentation,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { Profile, ProfileWithStats } from "@/lib/queries/profile";
import { switchProfile, deleteProfile } from "@/lib/actions/profile";
import { getAvatarUrl } from "@/lib/utils/avatar";
import { useLocale } from "@/components/providers/locale-provider";
import { TablePagination } from "@/components/shared/table-pagination";

type ProfileType = Profile | ProfileWithStats;

interface ProfileTableProps {
  profiles: ProfileWithStats[];
  activeProfileId: string | null;
  onEdit?: (profile: ProfileType) => void;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  className?: string;
}

function SortableHeader({
  column,
  children,
}: {
  column: { getIsSorted: () => false | "asc" | "desc"; toggleSorting: (desc?: boolean) => void };
  children: React.ReactNode;
}) {
  const sorted = column.getIsSorted();
  return (
    <Button
      variant="ghost"
      size="sm"
      className="-ms-3 h-8 data-[state=open]:bg-accent"
      onClick={() => column.toggleSorting(sorted === "asc")}
    >
      {children}
      {sorted === "asc" ? (
        <IconArrowUp className="ms-2 h-4 w-4" />
      ) : sorted === "desc" ? (
        <IconArrowDown className="ms-2 h-4 w-4" />
      ) : (
        <IconArrowsUpDown className="ms-2 h-4 w-4 opacity-50" />
      )}
    </Button>
  );
}

export function ProfileTable({
  profiles,
  activeProfileId,
  onEdit,
  selectedIds = [],
  onSelectionChange,
  className,
}: ProfileTableProps) {
  const { t } = useLocale();
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [pagination, setPagination] = React.useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });

  // Switching / deleting state
  const [isSwitching, setIsSwitching] = React.useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = React.useState<string | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  // Convert selectedIds array to RowSelectionState
  const rowSelection = React.useMemo(() => {
    const selection: RowSelectionState = {};
    for (const id of selectedIds) {
      selection[id] = true;
    }
    return selection;
  }, [selectedIds]);

  const handleRowSelectionChange = React.useCallback(
    (updaterOrValue: RowSelectionState | ((old: RowSelectionState) => RowSelectionState)) => {
      const newSelection = typeof updaterOrValue === "function" ? updaterOrValue(rowSelection) : updaterOrValue;
      const newSelectedIds = Object.keys(newSelection).filter((id) => newSelection[id]);
      onSelectionChange?.(newSelectedIds);
    },
    [rowSelection, onSelectionChange]
  );

  const handleSwitch = async (profile: ProfileWithStats) => {
    if (profile.id === activeProfileId) return;
    setIsSwitching(profile.id);
    try {
      const result = await switchProfile(profile.id);
      if (result.success) {
        toast.success(`${t("familyTable.toast.switched")} ${profile.first_name}`);
      } else {
        toast.error(result.error?._form?.[0] ?? t("familyTable.toast.switchFailed"));
      }
    } catch {
      toast.error(t("familyTable.toast.error"));
    } finally {
      setIsSwitching(null);
    }
  };

  const handleDeleteClick = (profile: ProfileWithStats) => {
    if (profile.profile_type === "owner") {
      toast.error(t("familyTable.toast.cannotDeleteOwner"));
      return;
    }
    setDeleteConfirmId(profile.id);
  };

  const confirmDelete = async () => {
    if (!deleteConfirmId) return;
    setIsDeleting(true);
    try {
      const result = await deleteProfile(deleteConfirmId);
      if (result.success) {
        toast.success(t("familyTable.toast.deleted"));
      } else {
        toast.error(result.error?._form?.[0] ?? t("familyTable.toast.deleteFailed"));
      }
    } catch {
      toast.error(t("familyTable.toast.error"));
    } finally {
      setIsDeleting(false);
    }
  };

  const columns = React.useMemo<ColumnDef<ProfileWithStats>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <Checkbox
            checked={
              table.getIsAllPageRowsSelected() ||
              (table.getIsSomePageRowsSelected() && "indeterminate")
            }
            onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
            aria-label="Select all"
            className="translate-y-[2px]"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label="Select row"
            className="translate-y-[2px]"
          />
        ),
        enableSorting: false,
        enableHiding: false,
      },
      {
        accessorKey: "first_name",
        header: ({ column }) => <SortableHeader column={column}>{t("familyTable.columns.name")}</SortableHeader>,
        cell: ({ row }) => {
          const profile = row.original;
          const fullName = `${profile.first_name} ${profile.last_name ?? ""}`.trim();
          const avatarUrl = getAvatarUrl(profile.avatar_url, profile.id);
          const isActive = profile.id === activeProfileId;

          return (
            <div className="flex items-center gap-3 min-w-[180px]">
              <div className="h-9 w-9 rounded-full overflow-hidden bg-muted shrink-0">
                <img
                  src={avatarUrl}
                  alt={fullName}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-medium">{fullName}</span>
                {isActive && (
                  <Badge variant="default" className="text-xs">
                    <IconCheck className="me-1 h-3 w-3" />
                    {t("familyTable.active")}
                  </Badge>
                )}
              </div>
            </div>
          );
        },
        sortingFn: (rowA, rowB) => {
          const nameA = `${rowA.original.first_name} ${rowA.original.last_name ?? ""}`.trim().toLowerCase();
          const nameB = `${rowB.original.first_name} ${rowB.original.last_name ?? ""}`.trim().toLowerCase();
          return nameA.localeCompare(nameB);
        },
      },
      {
        id: "relationship",
        header: t("familyTable.columns.relationship"),
        cell: ({ row }) => {
          const profile = row.original;
          const isOwner = profile.profile_type === "owner";
          return isOwner ? (
            <Badge variant="secondary" className="text-xs">{t("familyTable.relationships.owner")}</Badge>
          ) : (
            <span className="text-muted-foreground">
              {profile.relationship ? t(`familyTable.relationships.${profile.relationship}`) : "-"}
            </span>
          );
        },
        enableSorting: false,
      },
      {
        id: "records",
        header: t("familyTable.columns.records"),
        cell: ({ row }) => {
          const profile = row.original;
          return (
            <div className="flex items-center gap-3">
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <IconFolder className="h-4 w-4" />
                    <span className="text-sm">{profile.documentsCount}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("nav.documents")}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <IconRadioactive className="h-4 w-4" />
                    <span className="text-sm">{profile.imagingStudiesCount}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("nav.imaging")}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <IconPill className="h-4 w-4" />
                    <span className="text-sm">{profile.medicationsCount}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("nav.medications")}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <IconMicrophone className="h-4 w-4" />
                    <span className="text-sm">{profile.voiceNotesCount}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("nav.voiceNotes")}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <IconPresentation className="h-4 w-4" />
                    <span className="text-sm">{profile.caseStudiesCount}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("nav.caseStudies")}</p></TooltipContent>
              </Tooltip>
            </div>
          );
        },
        enableSorting: false,
      },
      {
        id: "actions",
        header: () => <span className="text-center block">{t("common.actions")}</span>,
        cell: ({ row }) => {
          const profile = row.original;
          const isActive = profile.id === activeProfileId;
          const isOwner = profile.profile_type === "owner";
          const isProfileSwitching = isSwitching === profile.id;

          return (
            <div className="flex items-center justify-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn("h-8 w-8", isActive && "invisible")}
                    disabled={isProfileSwitching || isActive}
                    onClick={() => handleSwitch(profile)}
                  >
                    <IconSwitchHorizontal className="h-4 w-4" />
                    <span className="sr-only">{t("familyTable.switch")}</span>
                  </Button>
                </TooltipTrigger>
                {!isActive && (
                  <TooltipContent side="top"><p>{t("familyTable.switch")}</p></TooltipContent>
                )}
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => onEdit?.(profile)}
                  >
                    <IconPencil className="h-4 w-4" />
                    <span className="sr-only">{t("dataTable.actions.edit")}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("dataTable.actions.edit")}</p></TooltipContent>
              </Tooltip>
              {!isOwner && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:bg-destructive/10"
                      onClick={() => handleDeleteClick(profile)}
                    >
                      <IconTrash className="h-4 w-4" />
                      <span className="sr-only">{t("dataTable.actions.delete")}</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top"><p>{t("dataTable.actions.delete")}</p></TooltipContent>
                </Tooltip>
              )}
            </div>
          );
        },
      },
    ],
    [activeProfileId, isSwitching, onEdit, t]
  );

  const table = useReactTable({
    data: profiles,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    onRowSelectionChange: handleRowSelectionChange,
    getRowId: (row) => row.id,
    state: {
      sorting,
      pagination,
      rowSelection,
    },
  });

  const deleteProfile_ = deleteConfirmId
    ? profiles.find((p) => p.id === deleteConfirmId)
    : null;

  return (
    <div className={cn("space-y-2", className)}>
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() && "selected"}
                  className={cn(
                    row.original.id === activeProfileId && "bg-primary/5"
                  )}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  {t("family.noProfiles")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <TablePagination table={table} />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={!!deleteConfirmId}
        onOpenChange={(open) => !open && setDeleteConfirmId(null)}
        title={t("familyTable.deleteProfile.title")}
        description={
          deleteProfile_
            ? `${t("familyTable.deleteProfile.description")} ${deleteProfile_.first_name}`
            : ""
        }
        confirmLabel={t("familyTable.deleteProfile.confirm")}
        variant="destructive"
        onConfirm={confirmDelete}
        isLoading={isDeleting}
      />
    </div>
  );
}
