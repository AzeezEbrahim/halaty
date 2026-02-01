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
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { toggleMedicationActive, deleteMedication } from "@/lib/actions/medications";
import type { Medication } from "@/lib/queries/medications";

interface MedicationsDataTableProps {
  medications: Medication[];
  onEdit?: (medication: Medication) => void;
  onBulkDelete?: (ids: string[]) => void;
  className?: string;
}

function formatDate(dateString: string | null): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString("en-US", {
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
      className="-ml-3 h-8 data-[state=open]:bg-accent"
      onClick={() => column.toggleSorting(sorted === "asc")}
    >
      {children}
      {sorted === "asc" ? (
        <IconArrowUp className="ml-2 h-4 w-4" />
      ) : sorted === "desc" ? (
        <IconArrowDown className="ml-2 h-4 w-4" />
      ) : (
        <IconArrowsUpDown className="ml-2 h-4 w-4 opacity-50" />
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
}: {
  medication: Medication;
  onEdit?: (medication: Medication) => void;
  onDelete?: (id: string) => void;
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
          medication.is_active ? "Medication marked as inactive" : "Medication marked as active"
        );
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to update medication status");
      }
    } catch {
      toast.error("An error occurred");
    } finally {
      setIsTogglingActive(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const result = await deleteMedication(medication.id);
      if (result.success) {
        toast.success("Medication deleted successfully");
        onDelete?.(medication.id);
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to delete medication");
      }
    } catch {
      toast.error("An error occurred while deleting");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Switch
        checked={medication.is_active}
        onCheckedChange={handleToggleActive}
        disabled={isTogglingActive}
        aria-label={medication.is_active ? "Mark as inactive" : "Mark as active"}
      />
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        onClick={() => onEdit?.(medication)}
        title="Edit"
      >
        <IconPencil className="h-4 w-4" />
        <span className="sr-only">Edit</span>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
        onClick={() => setShowDeleteConfirm(true)}
        title="Delete"
      >
        <IconTrash className="h-4 w-4" />
        <span className="sr-only">Delete</span>
      </Button>

      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title="Delete Medication"
        description="Are you sure you want to delete this medication? This action cannot be undone."
        confirmLabel="Delete"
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
  onBulkDelete,
  className,
}: MedicationsDataTableProps) {
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "name", desc: false },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({
    instructions: false,
    duration: false,
  });
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});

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
        header: ({ column }) => <SortableHeader column={column}>Name</SortableHeader>,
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
        header: ({ column }) => <SortableHeader column={column}>Dosage</SortableHeader>,
        cell: ({ row }) => (
          <span className="truncate max-w-[120px] block">
            {row.original.dosage || "-"}
          </span>
        ),
      },
      {
        accessorKey: "frequency",
        header: ({ column }) => <SortableHeader column={column}>Frequency</SortableHeader>,
        cell: ({ row }) => (
          <span className="truncate max-w-[150px] block">
            {row.original.frequency || "-"}
          </span>
        ),
      },
      {
        id: "duration",
        header: "Duration",
        cell: ({ row }) => {
          const med = row.original;
          if (!med.start_date) return "-";
          return (
            <span className="text-sm whitespace-nowrap">
              {formatDate(med.start_date)}
              {med.end_date ? (
                <> → {formatDate(med.end_date)}</>
              ) : (
                <span className="text-muted-foreground ml-1">(Ongoing)</span>
              )}
            </span>
          );
        },
      },
      {
        accessorKey: "is_active",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.is_active ? "default" : "secondary"}>
            {row.original.is_active ? (
              <>
                <IconCheck className="mr-1 h-3 w-3" />
                Active
              </>
            ) : (
              <>
                <IconX className="mr-1 h-3 w-3" />
                Inactive
              </>
            )}
          </Badge>
        ),
      },
      {
        id: "instructions",
        accessorKey: "instructions",
        header: "Instructions",
        cell: ({ row }) => (
          <span className="truncate max-w-[200px] block text-sm text-muted-foreground">
            {row.original.instructions || "-"}
          </span>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => (
          <ActionCell
            medication={row.original}
            onEdit={onEdit}
          />
        ),
      },
    ],
    [onEdit]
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
    onRowSelectionChange: setRowSelection,
    getRowId: (row) => row.id,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
    },
  });

  // Get selected medication IDs
  const selectedRows = table.getFilteredSelectedRowModel().rows;
  const selectedIds = selectedRows.map((row) => row.original.id);

  const handleBulkDelete = () => {
    if (selectedIds.length > 0 && onBulkDelete) {
      onBulkDelete(selectedIds);
      setRowSelection({});
    }
  };

  return (
    <div className={cn("space-y-2", className)}>
      {/* Bulk actions + Column visibility dropdown */}
      <div className="flex items-center justify-between">
        {/* Bulk actions - left side */}
        <div className={cn(
          "flex items-center gap-2 transition-opacity",
          selectedIds.length > 0 ? "opacity-100" : "opacity-0 pointer-events-none"
        )}>
          <span className="text-sm text-muted-foreground">
            {selectedIds.length} selected
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setRowSelection({})}
          >
            Clear
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleBulkDelete}
          >
            <IconTrash className="mr-2 h-4 w-4" />
            Delete
          </Button>
        </div>

        {/* Columns dropdown - right side */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              Columns
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {table
              .getAllColumns()
              .filter((column) => column.getCanHide())
              .map((column) => {
                const columnNames: Record<string, string> = {
                  name: "Name",
                  dosage: "Dosage",
                  frequency: "Frequency",
                  duration: "Duration",
                  is_active: "Status",
                  instructions: "Instructions",
                };
                return (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={column.getIsVisible()}
                    onCheckedChange={(value) => column.toggleVisibility(!!value)}
                  >
                    {columnNames[column.id] || column.id}
                  </DropdownMenuCheckboxItem>
                );
              })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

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
                  No medications found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
