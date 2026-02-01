"use client";

import * as React from "react";
import Link from "next/link";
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
import Image from "next/image";
import {
  IconRadar,
  IconArrowUp,
  IconArrowDown,
  IconArrowsUpDown,
  IconEye,
  IconTrash,
  IconDownload,
  IconMaximize,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import type { ImagingStudy } from "@/lib/queries/imaging";

interface ImagingDataTableProps {
  studies: ImagingStudy[];
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  className?: string;
}

const modalityLabels: Record<string, string> = {
  CT: "CT Scan",
  MRI: "MRI",
  XRAY: "X-Ray",
  US: "Ultrasound",
  MAMMO: "Mammography",
  PET: "PET Scan",
  OTHER: "Other",
};

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
 * Thumbnail component that loads DICOM preview from API
 */
function ImagingThumbnail({ studyId }: { studyId: string }) {
  const [hasError, setHasError] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(true);

  if (hasError) {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-muted">
        <IconRadar className="h-5 w-5 text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded bg-black">
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted">
          <IconRadar className="h-5 w-5 text-muted-foreground animate-pulse" />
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

export function ImagingDataTable({
  studies,
  onDelete,
  onBulkDelete,
  className,
}: ImagingDataTableProps) {
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "study_date", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({
    total_size_bytes: false,
    series_count: false,
  });
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});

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
        header: ({ column }) => <SortableHeader column={column}>Title</SortableHeader>,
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
        header: ({ column }) => <SortableHeader column={column}>Modality</SortableHeader>,
        cell: ({ row }) => (
          <Badge variant="secondary" className="text-xs">
            {modalityLabels[row.original.modality] || row.original.modality}
          </Badge>
        ),
      },
      {
        accessorKey: "study_date",
        header: ({ column }) => <SortableHeader column={column}>Study Date</SortableHeader>,
        cell: ({ row }) => formatDate(row.original.study_date),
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
        header: ({ column }) => <SortableHeader column={column}>Upload Date</SortableHeader>,
        cell: ({ row }) => formatDate(row.original.created_at),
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
        header: ({ column }) => <SortableHeader column={column}>Body Part</SortableHeader>,
        cell: ({ row }) => (
          <span className="truncate max-w-[150px] block">
            {row.original.body_part || "-"}
          </span>
        ),
      },
      {
        accessorKey: "image_count",
        header: ({ column }) => <SortableHeader column={column}>Images</SortableHeader>,
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.image_count}
          </span>
        ),
      },
      {
        id: "series_count",
        accessorKey: "series_count",
        header: ({ column }) => <SortableHeader column={column}>Series</SortableHeader>,
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.series_count}
          </span>
        ),
      },
      {
        id: "total_size_bytes",
        accessorKey: "total_size_bytes",
        header: ({ column }) => <SortableHeader column={column}>Size</SortableHeader>,
        cell: ({ row }) => formatFileSize(row.original.total_size_bytes),
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const study = row.original;
          return (
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-8 w-8" asChild title="Quick View">
                <Link href={`/dashboard/imaging/${study.id}`}>
                  <IconEye className="h-4 w-4" />
                  <span className="sr-only">Quick View</span>
                </Link>
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8" asChild title="Advanced Viewer">
                <Link href={`/dashboard/imaging/${study.id}/viewer`}>
                  <IconMaximize className="h-4 w-4" />
                  <span className="sr-only">Advanced Viewer</span>
                </Link>
              </Button>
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
                title="Download"
              >
                <IconDownload className="h-4 w-4" />
                <span className="sr-only">Download</span>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => onDelete?.(study.id)}
                title="Delete"
              >
                <IconTrash className="h-4 w-4" />
                <span className="sr-only">Delete</span>
              </Button>
            </div>
          );
        },
      },
    ],
    [onDelete]
  );

  const table = useReactTable({
    data: studies,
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

  // Get selected study IDs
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
                  title: "Title",
                  modality: "Modality",
                  study_date: "Study Date",
                  created_at: "Upload Date",
                  body_part: "Body Part",
                  image_count: "Images",
                  series_count: "Series",
                  total_size_bytes: "Size",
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
                  No imaging scans found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
