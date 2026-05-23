"use client";

import * as React from "react";
import Link from "next/link";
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
import {
  IconPresentation,
  IconArrowUp,
  IconArrowDown,
  IconArrowsUpDown,
  IconPencil,
  IconTrash,
  IconShare,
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
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import type { CaseStudyWithShareInfo } from "@/lib/queries/case-studies";
import { useLocale } from "@/components/providers/locale-provider";
import { TablePagination } from "@/components/shared/table-pagination";
import { useRouter } from "next/navigation";

interface CaseStudiesDataTableProps {
  caseStudies: CaseStudyWithShareInfo[];
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  className?: string;
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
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

export function CaseStudiesDataTable({
  caseStudies,
  onDelete,
  onBulkDelete: _onBulkDelete,
  selectedIds = [],
  onSelectionChange,
  className,
}: CaseStudiesDataTableProps) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "created_at", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({
    description: true,
  });
  const [pagination, setPagination] = React.useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });

  // Convert selectedIds array to RowSelectionState
  const rowSelection = React.useMemo(() => {
    const selection: RowSelectionState = {};
    for (const id of selectedIds) {
      selection[id] = true;
    }
    return selection;
  }, [selectedIds]);

  // Handle row selection change
  const handleRowSelectionChange = React.useCallback(
    (updaterOrValue: RowSelectionState | ((old: RowSelectionState) => RowSelectionState)) => {
      const newSelection = typeof updaterOrValue === "function" ? updaterOrValue(rowSelection) : updaterOrValue;
      const newSelectedIds = Object.keys(newSelection).filter((id) => newSelection[id]);
      onSelectionChange?.(newSelectedIds);
    },
    [rowSelection, onSelectionChange]
  );

  const columns = React.useMemo<ColumnDef<CaseStudyWithShareInfo>[]>(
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
        accessorKey: "title",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.title")}</SortableHeader>,
        cell: ({ row }) => {
          const caseStudy = row.original;
          return (
            <div className="flex items-center gap-3 min-w-[200px]">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
                <IconPresentation className="h-4 w-4" />
              </div>
              <Link
                href={`/dashboard/case-studies/${caseStudy.id}`}
                className="font-medium hover:underline truncate max-w-[300px]"
              >
                {caseStudy.title}
              </Link>
            </div>
          );
        },
      },
      {
        id: "description",
        accessorKey: "description",
        header: t("dataTable.columns.description"),
        cell: ({ row }) => (
          <span className="truncate max-w-[250px] block text-muted-foreground">
            {row.original.description || "-"}
          </span>
        ),
      },
      {
        accessorKey: "created_at",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.created")}</SortableHeader>,
        cell: ({ row }) => formatDate(row.original.created_at, locale),
        sortingFn: (rowA, rowB) => {
          const dateA = rowA.original.created_at;
          const dateB = rowB.original.created_at;
          if (!dateA && !dateB) return 0;
          if (!dateA) return 1;
          if (!dateB) return -1;
          return new Date(dateA).getTime() - new Date(dateB).getTime();
        },
      },
      {
        id: "actions",
        header: () => <span className="text-center block">{t("common.actions")}</span>,
        cell: ({ row }) => {
          const caseStudy = row.original;
          return (
            <div className="flex items-center justify-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                    <Link href={`/dashboard/case-studies/${caseStudy.id}/edit`}>
                      <IconPencil className="h-4 w-4" />
                      <span className="sr-only">{t("dataTable.actions.edit")}</span>
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("dataTable.actions.edit")}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                    <Link href={`/dashboard/shares/new?caseStudyId=${caseStudy.id}`}>
                      <IconShare className="h-4 w-4" />
                      <span className="sr-only">{t("dataTable.actions.share")}</span>
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("dataTable.actions.share")}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:bg-destructive/10"
                    onClick={() => onDelete?.(caseStudy.id)}
                  >
                    <IconTrash className="h-4 w-4" />
                    <span className="sr-only">{t("dataTable.actions.delete")}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("dataTable.actions.delete")}</p></TooltipContent>
              </Tooltip>
            </div>
          );
        },
      },
    ],
    [onDelete, t, locale]
  );

  const table = useReactTable({
    data: caseStudies,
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
                  className="cursor-pointer"
                  onClick={(e) => {
                    // Don't navigate if clicking on interactive elements
                    const target = e.target as HTMLElement;
                    if (target.closest("button, a, input, [role='checkbox']")) return;
                    router.push(`/dashboard/case-studies/${row.original.id}`);
                  }}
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
                  {t("dataTable.empty.noCaseStudies")}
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
