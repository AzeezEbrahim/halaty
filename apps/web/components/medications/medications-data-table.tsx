"use client";

import * as React from "react";
import Image from "next/image";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
  type VisibilityState,
  type RowSelectionState,
  type PaginationState,
} from "@tanstack/react-table";
import { toast } from "sonner";
import Link from "next/link";
import {
  IconArrowUp,
  IconArrowDown,
  IconArrowsUpDown,
  IconPencil,
  IconTrash,
  IconSparkles,
  IconUpload,
  IconFileText,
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
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { toggleMedicationActive, deleteMedication } from "@/lib/actions/medications";
import type { Medication } from "@/lib/queries/medications";
import { useLocale } from "@/components/providers/locale-provider";
import { FileTypeIcon } from "@/components/shared/file-type-icon";
import { TablePagination } from "@/components/shared/table-pagination";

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
    // Force Gregorian calendar — ar-SA's default Islamic calendar resolves
    // differently in Node ICU vs browser ICU, causing hydration mismatches.
    calendar: "gregory",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Thumbnail component that loads medication photo from API
 */
const MedicationThumbnail = React.memo(function MedicationThumbnail({ medication }: { medication: Medication }) {
  const [hasError, setHasError] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(true);

  if (!medication.photo_path || hasError) {
    return <FileTypeIcon type="medication" size="md" />;
  }

  return (
    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-muted">
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <FileTypeIcon type="medication" size="md" className="animate-pulse" />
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
});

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
 * Status cell component with toggle switch
 */
function StatusCell({
  medication,
  t,
}: {
  medication: Medication;
  t: (key: string) => string;
}) {
  const [isToggling, setIsToggling] = React.useState(false);

  const handleToggle = async () => {
    setIsToggling(true);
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
      setIsToggling(false);
    }
  };

  const isActive = medication.is_active;
  const label = isActive ? t("dataTable.status.active") : t("dataTable.status.inactive");

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isActive}
      aria-label={isActive ? t("dataTable.actions.markInactive") : t("dataTable.actions.markActive")}
      disabled={isToggling}
      onClick={handleToggle}
      className={cn(
        "relative inline-flex h-6 min-w-[4.5rem] items-center rounded-full px-1.5 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 outline-none disabled:cursor-not-allowed disabled:opacity-50",
        isActive
          ? "bg-primary text-primary-foreground"
          : "bg-muted text-muted-foreground"
      )}
    >
      {/* Thumb dot */}
      <span
        className={cn(
          "absolute top-1 size-4 rounded-full bg-background shadow-sm transition-all",
          isActive ? "start-[calc(100%-1.25rem)]" : "start-1"
        )}
      />
      {/* Label */}
      <span className={cn("relative w-full text-center", isActive ? "pe-3" : "ps-3")}>
        {label}
      </span>
    </button>
  );
}

/**
 * Action cell component with edit and delete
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
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);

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
    <div className="flex items-center justify-center gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => onEdit?.(medication)}
          >
            <IconPencil className="h-4 w-4" />
            <span className="sr-only">{t("dataTable.actions.edit")}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top"><p>{t("dataTable.actions.edit")}</p></TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive hover:bg-destructive/10"
            onClick={() => setShowDeleteConfirm(true)}
          >
            <IconTrash className="h-4 w-4" />
            <span className="sr-only">{t("dataTable.actions.delete")}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top"><p>{t("dataTable.actions.delete")}</p></TooltipContent>
      </Tooltip>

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
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({});
  const [pagination, setPagination] = React.useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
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
        accessorKey: "dosage_amount",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.dosage")}</SortableHeader>,
        cell: ({ row }) => {
          const med = row.original;
          if (!med.dosage_amount) return "-";
          const unitLabel = med.dosage_unit ? t(`medicationDialog.dosageUnits.${med.dosage_unit}`) : "";
          return (
            <span className="truncate max-w-[120px] block">
              {med.dosage_amount} {unitLabel}
            </span>
          );
        },
      },
      {
        accessorKey: "frequency_unit",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.frequency")}</SortableHeader>,
        cell: ({ row }) => {
          const unit = row.original.frequency_unit;
          if (!unit) return "-";
          if (unit === "as_needed") return t("medicationDialog.asNeeded");
          const count = row.original.frequency_count;
          if (!count) return "-";
          if (count === 1) {
            const label = t(`medicationDialog.frequencySingular.${unit}`);
            if (label) return <span className="truncate max-w-[150px] block">{label}</span>;
          }
          return (
            <span className="truncate max-w-[150px] block">
              {t("medicationDialog.everyN").replace("{count}", String(count)).replace("{unit}", t(`medicationDialog.frequencyUnitsPlural.${unit}`))}
            </span>
          );
        },
      },
      {
        id: "source",
        header: t("dataTable.columns.source"),
        cell: ({ row }) => {
          const med = row.original;
          const sourceDoc = med.source_document;
          if (med.ai_suggested && sourceDoc) {
            return (
              <div className="flex items-center gap-1.5 min-w-0">
                <Badge variant="secondary" className="gap-1 shrink-0 text-[11px] px-1.5 py-0">
                  <IconSparkles className="h-3 w-3" />
                  {t("dataTable.status.aiExtracted")}
                </Badge>
                <Link
                  href={`/dashboard/documents/${sourceDoc.id}`}
                  className="text-xs text-muted-foreground hover:text-foreground hover:underline truncate max-w-[120px]"
                  title={sourceDoc.title ?? undefined}
                >
                  <span className="flex items-center gap-1">
                    <IconFileText className="h-3 w-3 shrink-0" />
                    <span className="truncate">{sourceDoc.title ?? sourceDoc.id.slice(0, 8)}</span>
                  </span>
                </Link>
              </div>
            );
          }
          if (med.ai_suggested) {
            return (
              <Badge variant="secondary" className="gap-1 shrink-0 text-[11px] px-1.5 py-0">
                <IconSparkles className="h-3 w-3" />
                {t("dataTable.status.aiExtracted")}
              </Badge>
            );
          }
          return (
            <Badge variant="outline" className="gap-1 text-[11px] px-1.5 py-0">
              <IconUpload className="h-3 w-3" />
              {t("dataTable.status.manualUpload")}
            </Badge>
          );
        },
      },
      {
        accessorKey: "start_date",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.startDate")}</SortableHeader>,
        cell: ({ row }) => (
          <span className="text-sm whitespace-nowrap">
            {formatDate(row.original.start_date, locale)}
          </span>
        ),
      },
      {
        accessorKey: "end_date",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.endDate")}</SortableHeader>,
        cell: ({ row }) => {
          const med = row.original;
          if (!med.start_date && !med.end_date) return "-";
          if (!med.end_date) {
            return (
              <span className="text-sm text-muted-foreground whitespace-nowrap">
                {t("dataTable.status.ongoing")}
              </span>
            );
          }
          return (
            <span className="text-sm whitespace-nowrap">
              {formatDate(med.end_date, locale)}
            </span>
          );
        },
      },
      {
        accessorKey: "is_active",
        header: t("dataTable.columns.status"),
        cell: ({ row }) => (
          <StatusCell medication={row.original} t={t} />
        ),
      },
      {
        id: "instructions",
        accessorKey: "instructions",
        header: t("dataTable.columns.instructions"),
        cell: ({ row }) => {
          const instructions = row.original.instructions;
          if (!instructions) return <span className="text-muted-foreground">-</span>;
          return (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="truncate max-w-[200px] block text-sm text-muted-foreground cursor-default">
                  {instructions}
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-xs whitespace-pre-wrap">
                {instructions}
              </TooltipContent>
            </Tooltip>
          );
        },
      },
      {
        id: "actions",
        header: () => <span className="text-center block">{t("common.actions")}</span>,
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
    getPaginationRowModel: getPaginationRowModel(),
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: setPagination,
    onRowSelectionChange: handleRowSelectionChange,
    getRowId: (row) => row.id,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      pagination,
      rowSelection,
    },
  });

  return (
    <div className={cn("space-y-2", className)}>
      {/* Table */}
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
      <TablePagination table={table} />
    </div>
  );
}
