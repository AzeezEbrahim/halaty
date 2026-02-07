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
  IconDotsVertical,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import type { Document } from "@/lib/queries/documents";
import { useLocale } from "@/components/providers/locale-provider";

interface DocumentsDataTableProps {
  documents: Document[];
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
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

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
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

export function DocumentsDataTable({
  documents,
  onDelete,
  onBulkDelete: _onBulkDelete,
  selectedIds,
  onSelectionChange,
  className,
}: DocumentsDataTableProps) {
  const { t, locale } = useLocale();
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "document_date", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({
    tags: false,
    file_size: false,
    ai_status: true,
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
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.title")}</SortableHeader>,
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
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.type")}</SortableHeader>,
        cell: ({ row }) => (
          <Badge variant="secondary" className="uppercase text-xs">
            {row.original.file_format}
          </Badge>
        ),
      },
      {
        accessorKey: "document_date",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.date")}</SortableHeader>,
        cell: ({ row }) => formatDate(row.original.document_date, locale),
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
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.hospital")}</SortableHeader>,
        cell: ({ row }) => (
          <span className="truncate max-w-[180px] block">
            {row.original.hospital_name || "-"}
          </span>
        ),
      },
      {
        accessorKey: "doctor_name",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.doctor")}</SortableHeader>,
        cell: ({ row }) => (
          <span className="truncate max-w-[150px] block">
            {row.original.doctor_name || "-"}
          </span>
        ),
      },
      {
        id: "ai_status",
        accessorKey: "processing_status",
        header: t("dataTable.columns.aiStatus"),
        cell: ({ row }) => {
          const status = row.original.processing_status;
          switch (status) {
            case "pending":
              return (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <IconCircleDashed className="h-4 w-4" />
                  <span className="text-xs">{t("dataTable.status.pending")}</span>
                </div>
              );
            case "processing":
              return (
                <div className="flex items-center gap-1.5 text-blue-500">
                  <IconLoader2 className="h-4 w-4 animate-spin" />
                  <span className="text-xs">{t("dataTable.status.processing")}</span>
                </div>
              );
            case "completed":
              return (
                <div className="flex items-center gap-1.5 text-green-500">
                  <IconCircleCheck className="h-4 w-4" />
                  <span className="text-xs">{t("dataTable.status.complete")}</span>
                </div>
              );
            case "failed":
              return (
                <div className="flex items-center gap-1.5 text-destructive">
                  <IconCircleX className="h-4 w-4" />
                  <span className="text-xs">{t("dataTable.status.failed")}</span>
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
        header: t("dataTable.columns.tags"),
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
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.size")}</SortableHeader>,
        cell: ({ row }) => formatFileSize(row.original.file_size_bytes),
      },
      {
        id: "actions",
        header: () => <span className="text-end block">{t("common.actions")}</span>,
        cell: ({ row }) => {
          const doc = row.original;
          return (
            <div className="flex justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8">
                    <IconDotsVertical className="h-4 w-4" />
                    <span className="sr-only">{t("common.actions")}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link href={`/dashboard/documents/${doc.id}`}>
                      <IconEye className="me-2 h-4 w-4" />
                      {t("dataTable.actions.view")}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={`/dashboard/documents/${doc.id}?edit=true`}>
                      <IconPencil className="me-2 h-4 w-4" />
                      {t("dataTable.actions.edit")}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => onDelete?.(doc.id)}
                    className="text-destructive focus:text-destructive"
                  >
                    <IconTrash className="me-2 h-4 w-4" />
                    {t("dataTable.actions.delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [onDelete, t, locale]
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
                  {t("dataTable.empty.noDocuments")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
