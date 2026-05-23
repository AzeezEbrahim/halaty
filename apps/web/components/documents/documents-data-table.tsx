"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { createBrowserClient } from "@workspace/supabase/client";
import type { Document } from "@/lib/queries/documents";
import { useLocale } from "@/components/providers/locale-provider";
import { FileTypeIcon } from "@/components/shared/file-type-icon";
import { TablePagination } from "@/components/shared/table-pagination";

interface DocumentsDataTableProps {
  documents: Document[];
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  onPreview?: (doc: Document) => void;
  activeId?: string;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  className?: string;
}

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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

export function DocumentsDataTable({
  documents,
  onDelete,
  onBulkDelete: _onBulkDelete,
  onPreview,
  activeId,
  selectedIds,
  onSelectionChange,
  className,
}: DocumentsDataTableProps) {
  const { t, locale } = useLocale();
  const router = useRouter();

  // Live processing status — poll processing_jobs for in-flight documents
  const [statusOverrides, setStatusOverrides] = React.useState<Record<string, string>>({});
  const liveDocuments = React.useMemo(
    () =>
      documents.map((doc) =>
        statusOverrides[doc.id]
          ? { ...doc, processing_status: statusOverrides[doc.id] as Document["processing_status"] }
          : doc
      ),
    [documents, statusOverrides]
  );

  React.useEffect(() => {
    const hasInflight = documents.some(
      (d) => d.processing_status === "pending" || d.processing_status === "processing"
    );
    if (!hasInflight) return;

    const supabase = createBrowserClient();
    const inflightIds = documents
      .filter((d) => d.processing_status === "pending" || d.processing_status === "processing")
      .map((d) => d.id);

    const interval = setInterval(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase as any)
        .from("processing_jobs")
        .select("document_id, status")
        .in("document_id", inflightIds)
        .order("created_at", { ascending: false });

      if (!data) return;
      const overrides: Record<string, string> = {};
      for (const job of data as { document_id: string; status: string }[]) {
        // Only keep the latest job per document (already ordered desc)
        if (!overrides[job.document_id]) {
          overrides[job.document_id] = job.status;
        }
      }
      setStatusOverrides((prev) => {
        // Only update if something changed
        const changed = Object.keys(overrides).some((id) => prev[id] !== overrides[id]);
        return changed ? { ...prev, ...overrides } : prev;
      });
    }, 3000);

    return () => clearInterval(interval);
  }, [documents]);

  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "uploaded", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({
    tags: false,
    file_size: false,
    ai_status: true,
  });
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
          const meta = doc.ai_metadata as Record<string, unknown> | null;
          const dupTotal = (meta?.duplicates as { total?: number } | undefined)?.total ?? 0;
          return (
            <div className="flex items-center gap-3 min-w-[200px]">
              <FileTypeIcon type="document" format={doc.file_format} size="md" />
              <div className="min-w-0">
                <Link
                  href={`/dashboard/documents/${doc.id}`}
                  className="font-medium hover:underline truncate max-w-[300px] block"
                >
                  {doc.title}
                </Link>
                {dupTotal > 0 && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="text-[10px] text-amber-600 dark:text-amber-400">
                          {t("dataTable.status.duplicatesSkipped").replace("{count}", String(dupTotal))}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>{t("dataTable.status.duplicatesSkipped").replace("{count}", String(dupTotal))}</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </div>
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
        id: "uploaded",
        accessorKey: "created_at",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.uploadDate")}</SortableHeader>,
        cell: ({ row }) => (
          <span className="text-muted-foreground text-xs whitespace-nowrap">
            {formatDate(row.original.created_at, locale)}
          </span>
        ),
        sortingFn: (rowA, rowB) => {
          const a = rowA.original.created_at;
          const b = rowB.original.created_at;
          return new Date(a).getTime() - new Date(b).getTime();
        },
      },
      {
        accessorKey: "document_date",
        header: ({ column }) => (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <div>
                  <SortableHeader column={column}>{t("dataTable.columns.date")}</SortableHeader>
                </div>
              </TooltipTrigger>
              <TooltipContent>
                <p>{t("dataTable.columns.dateTooltip")}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ),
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
        header: () => <span className="text-center block">{t("common.actions")}</span>,
        cell: ({ row }) => {
          const doc = row.original;
          return (
            <div className="flex items-center justify-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => onPreview?.(doc)}
                  >
                    <IconEye className="h-4 w-4" />
                    <span className="sr-only">{t("dataTable.actions.view")}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("dataTable.actions.view")}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                    <Link href={`/dashboard/documents/${doc.id}?edit=true`}>
                      <IconPencil className="h-4 w-4" />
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
                    className="h-8 w-8 text-destructive hover:bg-destructive/10"
                    onClick={() => onDelete?.(doc.id)}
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
    [onDelete, onPreview, t, locale]
  );

  const table = useReactTable({
    data: liveDocuments,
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
                  data-active={activeId === row.original.id || undefined}
                  className={cn(
                    "cursor-pointer",
                    activeId === row.original.id && "bg-muted/50"
                  )}
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest("a, button, input, [role=checkbox]")) return;
                    router.push(`/dashboard/documents/${row.original.id}`);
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
                  {t("dataTable.empty.noDocuments")}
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
