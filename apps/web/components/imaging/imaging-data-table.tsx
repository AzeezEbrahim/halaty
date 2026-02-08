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
  type RowSelectionState,
  type PaginationState,
} from "@tanstack/react-table";
import Image from "next/image";
import {
  IconArrowUp,
  IconArrowDown,
  IconArrowsUpDown,
  IconEye,
  IconEdit,
  IconTrash,
  IconDownload,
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import type { ImagingStudy } from "@/lib/queries/imaging";
import { IMAGING_MODALITY_LABELS } from "@/lib/constants/imaging";
import { useLocale } from "@/components/providers/locale-provider";
import { FileTypeIcon } from "@/components/shared/file-type-icon";
import { TablePagination } from "@/components/shared/table-pagination";

interface ImagingDataTableProps {
  studies: ImagingStudy[];
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  className?: string;
}

const modalityLabels = IMAGING_MODALITY_LABELS;

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
 * Thumbnail component that loads DICOM preview from API
 */
const ImagingThumbnail = React.memo(function ImagingThumbnail({ studyId }: { studyId: string }) {
  const [hasError, setHasError] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(true);

  if (hasError) {
    return <FileTypeIcon type="imaging" size="md" />;
  }

  return (
    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded bg-black">
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted">
          <FileTypeIcon type="imaging" size="md" className="animate-pulse" />
        </div>
      )}
      <Image
        src={`/api/imaging/${studyId}/thumbnail`}
        alt="Scan preview"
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

export function ImagingDataTable({
  studies,
  onDelete,
  onBulkDelete: _onBulkDelete,
  selectedIds,
  onSelectionChange,
  className,
}: ImagingDataTableProps) {
  const { t, locale } = useLocale();
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "study_date", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [pagination, setPagination] = React.useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });

  // Convert selectedIds array to RowSelectionState object
  const rowSelectionFromProps = React.useMemo(() => {
    if (!selectedIds) return {};
    return Object.fromEntries(selectedIds.map(id => [id, true]));
  }, [selectedIds]);

  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>(rowSelectionFromProps);

  // Sync row selection with controlled prop
  React.useEffect(() => {
    if (selectedIds !== undefined) {
      setRowSelection(rowSelectionFromProps);
    }
  }, [selectedIds, rowSelectionFromProps]);

  // Handle row selection change
  const handleRowSelectionChange = React.useCallback(
    (updaterOrValue: React.SetStateAction<RowSelectionState>) => {
      const newSelection = typeof updaterOrValue === 'function'
        ? updaterOrValue(rowSelection)
        : updaterOrValue;
      setRowSelection(newSelection);

      if (onSelectionChange) {
        const newSelectedIds = Object.keys(newSelection).filter(id => newSelection[id]);
        onSelectionChange(newSelectedIds);
      }
    },
    [rowSelection, onSelectionChange]
  );

  const columns = React.useMemo<ColumnDef<ImagingStudy>[]>(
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
          const study = row.original;
          return (
            <div className="flex items-center gap-3 min-w-[200px]">
              <ImagingThumbnail studyId={study.id} />
              <Link
                href={`/dashboard/imaging/${study.id}`}
                className="font-medium hover:underline truncate max-w-[300px]"
              >
                {study.title}
              </Link>
            </div>
          );
        },
      },
      {
        accessorKey: "modality",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.modality")}</SortableHeader>,
        cell: ({ row }) => (
          <Badge variant="secondary" className="text-xs">
            {modalityLabels[row.original.modality] || row.original.modality}
          </Badge>
        ),
      },
      {
        accessorKey: "study_date",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.studyDate")}</SortableHeader>,
        cell: ({ row }) => formatDate(row.original.study_date, locale),
        sortingFn: (rowA, rowB) => {
          const dateA = rowA.original.study_date;
          const dateB = rowB.original.study_date;
          if (!dateA && !dateB) return 0;
          if (!dateA) return 1;
          if (!dateB) return -1;
          return new Date(dateA).getTime() - new Date(dateB).getTime();
        },
      },
      {
        accessorKey: "created_at",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.uploadDate")}</SortableHeader>,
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
        accessorKey: "body_part",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.bodyPart")}</SortableHeader>,
        cell: ({ row }) => (
          <span className="truncate max-w-[150px] block">
            {row.original.body_part || "-"}
          </span>
        ),
      },
      {
        accessorKey: "image_count",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.images")}</SortableHeader>,
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.image_count}
          </span>
        ),
      },
      {
        id: "actions",
        header: () => <span className="text-center block">{t("common.actions")}</span>,
        cell: ({ row }) => {
          const study = row.original;
          return (
            <div className="flex items-center justify-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                    <Link href={`/dashboard/imaging/${study.id}`}>
                      <IconEye className="h-4 w-4" />
                      <span className="sr-only">{t("dataTable.actions.view")}</span>
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("dataTable.actions.view")}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                    <Link href={`/dashboard/imaging/${study.id}?edit=true`}>
                      <IconEdit className="h-4 w-4" />
                      <span className="sr-only">{t("dataTable.actions.edit")}</span>
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("dataTable.actions.edit")}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => {
                      const a = document.createElement("a");
                      a.href = `/api/imaging/${study.id}/download`;
                      a.download = `${study.title || "imaging-study"}.zip`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                    }}
                  >
                    <IconDownload className="h-4 w-4" />
                    <span className="sr-only">{t("dataTable.actions.download")}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("dataTable.actions.download")}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    onClick={() => onDelete?.(study.id)}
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
    data: studies,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onPaginationChange: setPagination,
    onRowSelectionChange: handleRowSelectionChange,
    getRowId: (row) => row.id,
    state: {
      sorting,
      columnFilters,
      pagination,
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
                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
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
                  {t("dataTable.empty.noImaging")}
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
