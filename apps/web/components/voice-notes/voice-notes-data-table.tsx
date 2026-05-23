"use client";

import * as React from "react";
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
import {
  IconArrowUp,
  IconArrowDown,
  IconArrowsUpDown,
  IconMicrophone,
  IconPencil,
  IconTrash,
  IconPlayerPlay,
  IconPlayerPause,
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
import type { VoiceNote } from "@/lib/queries/voice-notes";
import { useLocale } from "@/components/providers/locale-provider";
import { TablePagination } from "@/components/shared/table-pagination";

interface VoiceNotesDataTableProps {
  voiceNotes: VoiceNote[];
  playingId?: string | null;
  onPlay?: (noteId: string, filePath: string) => void;
  onRename?: (note: VoiceNote) => void;
  onDelete?: (id: string) => void;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  className?: string;
}

function formatDuration(seconds: number | null): string {
  if (!seconds) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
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

export function VoiceNotesDataTable({
  voiceNotes,
  playingId,
  onPlay,
  onRename,
  onDelete,
  selectedIds = [],
  onSelectionChange,
  className,
}: VoiceNotesDataTableProps) {
  const { t, locale } = useLocale();
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "created_at", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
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

  const columns = React.useMemo<ColumnDef<VoiceNote>[]>(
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
          const note = row.original;
          return (
            <div className="flex items-center gap-3 min-w-[200px]">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted shrink-0">
                <IconMicrophone className="h-4 w-4 text-muted-foreground" />
              </div>
              <span className="font-medium truncate max-w-[300px]">{note.title}</span>
            </div>
          );
        },
      },
      {
        accessorKey: "created_at",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.date")}</SortableHeader>,
        cell: ({ row }) => formatDate(row.original.created_at, locale),
        sortingFn: (rowA, rowB) => {
          return new Date(rowA.original.created_at).getTime() - new Date(rowB.original.created_at).getTime();
        },
      },
      {
        accessorKey: "duration_seconds",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.duration")}</SortableHeader>,
        cell: ({ row }) => (
          <Badge variant="secondary" className="font-mono">
            {formatDuration(row.original.duration_seconds)}
          </Badge>
        ),
      },
      {
        id: "actions",
        header: () => <span className="text-center block">{t("common.actions")}</span>,
        cell: ({ row }) => {
          const note = row.original;
          const isPlaying = playingId === note.id;
          return (
            <div className="flex items-center justify-center gap-1">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(
                      "h-8 w-8",
                      isPlaying && "text-primary"
                    )}
                    onClick={() => onPlay?.(note.id, note.file_path)}
                  >
                    {isPlaying ? (
                      <IconPlayerPause className="h-4 w-4" />
                    ) : (
                      <IconPlayerPlay className="h-4 w-4" />
                    )}
                    <span className="sr-only">{isPlaying ? "Pause" : "Play"}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{isPlaying ? "Pause" : "Play"}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => onRename?.(note)}
                  >
                    <IconPencil className="h-4 w-4" />
                    <span className="sr-only">{t("voiceNotes.rename")}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("voiceNotes.rename")}</p></TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:bg-destructive/10"
                    onClick={() => onDelete?.(note.id)}
                  >
                    <IconTrash className="h-4 w-4" />
                    <span className="sr-only">{t("voiceNotes.delete")}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top"><p>{t("voiceNotes.delete")}</p></TooltipContent>
              </Tooltip>
            </div>
          );
        },
      },
    ],
    [t, locale, playingId, onPlay, onRename, onDelete]
  );

  const table = useReactTable({
    data: voiceNotes,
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
                  {t("voiceNotes.empty")}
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
