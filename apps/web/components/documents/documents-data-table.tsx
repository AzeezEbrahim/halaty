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
import {
  IconFile,
  IconFileTypePdf,
  IconPhoto,
  IconArrowUp,
  IconArrowDown,
  IconArrowsUpDown,
  IconEye,
  IconPencil,
  IconTrash,
  IconCircleDashed,
  IconLoader2,
  IconCircleCheck,
  IconCircleX,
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
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
} from "@workspace/ui/components/dropdown-menu";
import type { Document } from "@/lib/queries/documents";

interface DocumentsDataTableProps {
  documents: Document[];
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  className?: string;
}

const formatIcons: Record<string, React.ElementType> = {
  pdf: IconFileTypePdf,
  jpg: IconPhoto,
  png: IconPhoto,
  jpeg: IconPhoto,
  webp: IconPhoto,
  heic: IconPhoto,
  heif: IconPhoto,
  tiff: IconPhoto,
  gif: IconPhoto,
  bmp: IconPhoto,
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

export function DocumentsDataTable({
  documents,
  onDelete,
  onBulkDelete,
  className,
}: DocumentsDataTableProps) {
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "document_date", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({
    tags: false,
    file_size: false,
    ai_status: true,
  });
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});

  const columns = React.useMemo<ColumnDef<Document>[]>(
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
          const doc = row.original;
          const FormatIcon = formatIcons[doc.file_format] ?? IconFile;
          return (
            <div className="flex items-center gap-3 min-w-[200px]">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
                <FormatIcon className="h-4 w-4" />
              </div>
              <Link
                href={`/dashboard/documents/${doc.id}`}
                className="font-medium hover:underline truncate max-w-[300px]"
              >
                {doc.title}
              </Link>
            </div>
          );
        },
      },
      {
        accessorKey: "file_format",
        header: ({ column }) => <SortableHeader column={column}>Type</SortableHeader>,
        cell: ({ row }) => (
          <Badge variant="secondary" className="uppercase text-xs">
            {row.original.file_format}
          </Badge>
        ),
      },
      {
        accessorKey: "document_date",
        header: ({ column }) => <SortableHeader column={column}>Date</SortableHeader>,
        cell: ({ row }) => formatDate(row.original.document_date),
        sortingFn: (rowA, rowB) => {
          const dateA = rowA.original.document_date;
          const dateB = rowB.original.document_date;
          if (!dateA && !dateB) return 0;
          if (!dateA) return 1;
          if (!dateB) return -1;
          return new Date(dateA).getTime() - new Date(dateB).getTime();
        },
      },
      {
        accessorKey: "hospital_name",
        header: ({ column }) => <SortableHeader column={column}>Hospital</SortableHeader>,
        cell: ({ row }) => (
          <span className="truncate max-w-[180px] block">
            {row.original.hospital_name || "-"}
          </span>
        ),
      },
      {
        accessorKey: "doctor_name",
        header: ({ column }) => <SortableHeader column={column}>Doctor</SortableHeader>,
        cell: ({ row }) => (
          <span className="truncate max-w-[150px] block">
            {row.original.doctor_name || "-"}
          </span>
        ),
      },
      {
        id: "ai_status",
        accessorKey: "processing_status",
        header: "AI Status",
        cell: ({ row }) => {
          const status = row.original.processing_status;
          switch (status) {
            case "pending":
              return (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <IconCircleDashed className="h-4 w-4" />
                  <span className="text-xs">Pending</span>
                </div>
              );
            case "processing":
              return (
                <div className="flex items-center gap-1.5 text-blue-500">
                  <IconLoader2 className="h-4 w-4 animate-spin" />
                  <span className="text-xs">Processing</span>
                </div>
              );
            case "completed":
              return (
                <div className="flex items-center gap-1.5 text-green-500">
                  <IconCircleCheck className="h-4 w-4" />
                  <span className="text-xs">Complete</span>
                </div>
              );
            case "failed":
              return (
                <div className="flex items-center gap-1.5 text-destructive">
                  <IconCircleX className="h-4 w-4" />
                  <span className="text-xs">Failed</span>
                </div>
              );
            default:
              return <span className="text-xs text-muted-foreground">-</span>;
          }
        },
      },
      {
        id: "tags",
        accessorKey: "tags",
        header: "Tags",
        cell: ({ row }) => {
          const tags = row.original.tags;
          if (!tags || tags.length === 0) return "-";

          const visibleTags = tags.slice(0, 2);
          const hiddenCount = tags.length - 2;

          if (hiddenCount <= 0) {
            return (
              <div className="flex gap-1 flex-wrap max-w-[200px]">
                {visibleTags.map((tag) => (
                  <Badge key={tag} variant="outline" className="text-xs">
                    {tag}
                  </Badge>
                ))}
              </div>
            );
          }

          return (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex gap-1 flex-wrap max-w-[200px] cursor-default">
                    {visibleTags.map((tag) => (
                      <Badge key={tag} variant="outline" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                    <Badge variant="outline" className="text-xs">
                      +{hiddenCount}
                    </Badge>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-[250px]">
                  <div className="flex gap-1 flex-wrap">
                    {tags.map((tag) => (
                      <Badge key={tag} variant="secondary" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        },
      },
      {
        id: "file_size",
        accessorKey: "file_size_bytes",
        header: ({ column }) => <SortableHeader column={column}>Size</SortableHeader>,
        cell: ({ row }) => formatFileSize(row.original.file_size_bytes),
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const doc = row.original;
          return (
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-8 w-8" asChild title="View">
                <Link href={`/dashboard/documents/${doc.id}`}>
                  <IconEye className="h-4 w-4" />
                  <span className="sr-only">View</span>
                </Link>
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8" asChild title="Edit">
                <Link href={`/dashboard/documents/${doc.id}?edit=true`}>
                  <IconPencil className="h-4 w-4" />
                  <span className="sr-only">Edit</span>
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => onDelete?.(doc.id)}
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
    data: documents,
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

  // Get selected document IDs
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
                  file_format: "Type",
                  document_date: "Date",
                  hospital_name: "Hospital",
                  doctor_name: "Doctor",
                  ai_status: "AI Status",
                  tags: "Tags",
                  file_size: "Size",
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
                  No documents found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
