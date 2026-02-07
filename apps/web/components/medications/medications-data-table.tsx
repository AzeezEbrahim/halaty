"use client";

import * as React from "react";
import Image from "next/image";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
  type VisibilityState,
  type RowSelectionState,
} from "@tanstack/react-table";
import { toast } from "sonner";
import {
  IconPill,
  IconArrowUp,
  IconArrowDown,
  IconArrowsUpDown,
  IconPencil,
  IconTrash,
  IconCheck,
  IconX,
  IconDotsVertical,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Switch } from "@workspace/ui/components/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { toggleMedicationActive, deleteMedication } from "@/lib/actions/medications";
import type { Medication } from "@/lib/queries/medications";
import { useLocale } from "@/components/providers/locale-provider";

interface MedicationsDataTableProps {
  medications: Medication[];
  onEdit?: (medication: Medication) => void;
  onBulkDelete?: (ids: string[]) => void;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  className?: string;
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Thumbnail component that loads medication photo from API
 */
function MedicationThumbnail({ medication }: { medication: Medication }) {
  const [hasError, setHasError] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(true);

  if (!medication.photo_path || hasError) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
        <IconPill className="h-5 w-5 text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-muted">
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <IconPill className="h-5 w-5 text-muted-foreground animate-pulse" />
        </div>
      )}
      <Image
        src={`/api/medications/${medication.id}/photo`}
        alt={medication.name}
        width={40}
        height={40}
        className={cn(
          "h-full w-full object-cover transition-opacity",
          isLoading ? "opacity-0" : "opacity-100"
        )}
        onLoad={() => setIsLoading(false)}
        onError={() => {
          setHasError(true);
          setIsLoading(false);
        }}
        unoptimized
      />
    </div>
  );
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

/**
 * Action cell component with toggle and delete
 */
function ActionCell({
  medication,
  onEdit,
  onDelete,
  t,
}: {
  medication: Medication;
  onEdit?: (medication: Medication) => void;
  onDelete?: (id: string) => void;
  t: (key: string) => string;
}) {
  const [isTogglingActive, setIsTogglingActive] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);

  const handleToggleActive = async () => {
    setIsTogglingActive(true);
    try {
      const result = await toggleMedicationActive(medication.id, !medication.is_active);
      if (result.success) {
        toast.success(
          medication.is_active ? t("dataTable.toast.markedInactive") : t("dataTable.toast.markedActive")
        );
      } else {
        toast.error(result.error?._form?.[0] ?? t("dataTable.toast.updateFailed"));
      }
    } catch {
      toast.error(t("dataTable.toast.error"));
    } finally {
      setIsTogglingActive(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteMedication(medication.id);
      if (result.success) {
        toast.success(t("dataTable.toast.deleteSuccess"));
        onDelete?.(medication.id);
      } else {
        toast.error(result.error?._form?.[0] ?? t("dataTable.toast.deleteFailed"));
      }
    } catch {
      toast.error(t("dataTable.toast.deleteError"));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex items-center justify-end gap-2">
      <Switch
        checked={medication.is_active}
        onCheckedChange={handleToggleActive}
        disabled={isTogglingActive}
        aria-label={medication.is_active ? t("dataTable.actions.markInactive") : t("dataTable.actions.markActive")}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8">
            <IconDotsVertical className="h-4 w-4" />
            <span className="sr-only">{t("common.actions")}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => onEdit?.(medication)}>
            <IconPencil className="me-2 h-4 w-4" />
            {t("dataTable.actions.edit")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => setShowDeleteConfirm(true)}
            className="text-destructive focus:text-destructive"
          >
            <IconTrash className="me-2 h-4 w-4" />
            {t("dataTable.actions.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title={t("dataTable.confirmDelete.title")}
        description={t("dataTable.confirmDelete.description")}
        confirmLabel={t("dataTable.actions.delete")}
        variant="destructive"
        onConfirm={handleDelete}
        isLoading={isDeleting}
      />
    </div>
  );
}

export function MedicationsDataTable({
  medications,
  onEdit,
  onBulkDelete: _onBulkDelete,
  selectedIds = [],
  onSelectionChange,
  className,
}: MedicationsDataTableProps) {
  const { t, locale } = useLocale();
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "name", desc: false },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({
    instructions: false,
    duration: false,
  });

  // Controlled row selection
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

  const columns = React.useMemo<ColumnDef<Medication>[]>(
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
        accessorKey: "name",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.name")}</SortableHeader>,
        cell: ({ row }) => {
          const med = row.original;
          return (
            <div className="flex items-center gap-3 min-w-[180px]">
              <MedicationThumbnail medication={med} />
              <span className={cn(
                "font-medium truncate max-w-[200px]",
                !med.is_active && "opacity-60"
              )}>
                {med.name}
              </span>
            </div>
          );
        },
      },
      {
        accessorKey: "dosage",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.dosage")}</SortableHeader>,
        cell: ({ row }) => (
          <span className="truncate max-w-[120px] block">
            {row.original.dosage || "-"}
          </span>
        ),
      },
      {
        accessorKey: "frequency",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.frequency")}</SortableHeader>,
        cell: ({ row }) => (
          <span className="truncate max-w-[150px] block">
            {row.original.frequency || "-"}
          </span>
        ),
      },
      {
        id: "duration",
        header: t("dataTable.columns.duration"),
        cell: ({ row }) => {
          const med = row.original;
          if (!med.start_date) return "-";
          return (
            <span className="text-sm whitespace-nowrap">
              {formatDate(med.start_date, locale)}
              {med.end_date ? (
                <> → {formatDate(med.end_date, locale)}</>
              ) : (
                <span className="text-muted-foreground ms-1">({t("dataTable.status.ongoing")})</span>
              )}
            </span>
          );
        },
      },
      {
        accessorKey: "is_active",
        header: t("dataTable.columns.status"),
        cell: ({ row }) => (
          <Badge variant={row.original.is_active ? "default" : "secondary"}>
            {row.original.is_active ? (
              <>
                <IconCheck className="me-1 h-3 w-3" />
                {t("dataTable.status.active")}
              </>
            ) : (
              <>
                <IconX className="me-1 h-3 w-3" />
                {t("dataTable.status.inactive")}
              </>
            )}
          </Badge>
        ),
      },
      {
        id: "instructions",
        accessorKey: "instructions",
        header: t("dataTable.columns.instructions"),
        cell: ({ row }) => (
          <span className="truncate max-w-[200px] block text-sm text-muted-foreground">
            {row.original.instructions || "-"}
          </span>
        ),
      },
      {
        id: "actions",
        header: () => <span className="text-end block">{t("common.actions")}</span>,
        cell: ({ row }) => (
          <ActionCell
            medication={row.original}
            onEdit={onEdit}
            t={t}
          />
        ),
      },
    ],
    [onEdit, t, locale]
  );

  const table = useReactTable({
    data: medications,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: handleRowSelectionChange,
    getRowId: (row) => row.id,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
    },
  });

  return (
    <div className={cn("space-y-2", className)}>
      {/* Table */}
      <div className="rounded-md border">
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
                  className={cn(!row.original.is_active && "opacity-60")}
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
                  {t("dataTable.empty.noMedications")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
