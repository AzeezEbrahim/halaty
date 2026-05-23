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
  type PaginationState,
  type RowSelectionState,
} from "@tanstack/react-table";
import {
  IconShare,
  IconArrowUp,
  IconArrowDown,
  IconArrowsUpDown,
  IconCopy,
  IconExternalLink,
  IconTrash,
  IconLinkOff,
  IconLink,
  IconClock,
  IconLock,
  IconWorld,
  IconLoader2,
  IconRefresh,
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
import type { ShareWithCaseStudy } from "@/lib/queries/shares";
import { getExpirationLabel, getShareStatusVariant } from "@/lib/constants/shares";
import { useLocale } from "@/components/providers/locale-provider";
import { TablePagination } from "@/components/shared/table-pagination";

interface SharesDataTableProps {
  shares: ShareWithCaseStudy[];
  onRevoke?: (id: string) => void;
  onDelete?: (id: string) => void;
  onBulkDelete?: (ids: string[]) => void;
  onCopyLink?: (shortCode: string) => void;
  onRegenerate?: (id: string) => void;
  isRevoking?: string | null;
  isDeleting?: string | null;
  isRegenerating?: string | null;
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

function getShareStatus(share: ShareWithCaseStudy): "active" | "expired" | "revoked" {
  if (share.status === "revoked") return "revoked";
  if (share.expires_at && new Date(share.expires_at) < new Date()) return "expired";
  return "active";
}

function getStatusIcon(status: "active" | "expired" | "revoked") {
  switch (status) {
    case "active":
      return <IconLink className="h-3.5 w-3.5" />;
    case "expired":
      return <IconClock className="h-3.5 w-3.5" />;
    case "revoked":
      return <IconLinkOff className="h-3.5 w-3.5" />;
  }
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

export function SharesDataTable({
  shares,
  onRevoke,
  onDelete,
  onBulkDelete: _onBulkDelete,
  onCopyLink,
  onRegenerate,
  isRevoking,
  isDeleting,
  isRegenerating,
  selectedIds = [],
  onSelectionChange,
  className,
}: SharesDataTableProps) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "created_at", desc: true },
  ]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({});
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

  const columns = React.useMemo<ColumnDef<ShareWithCaseStudy>[]>(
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
        accessorKey: "case_study",
        header: t("dataTable.columns.caseStudy"),
        cell: ({ row }) => {
          const share = row.original;
          return (
            <div className="flex items-center gap-3 min-w-[180px]">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
                <IconShare className="h-4 w-4" />
              </div>
              <Link
                href={`/dashboard/shares/${share.id}`}
                className="font-medium hover:underline truncate max-w-[250px]"
                onClick={(e) => e.stopPropagation()}
              >
                {share.case_study?.title ?? t("shareCard.unknownCaseStudy")}
              </Link>
            </div>
          );
        },
        enableSorting: false,
      },
      {
        id: "status",
        header: t("dataTable.columns.status"),
        cell: ({ row }) => {
          const status = getShareStatus(row.original);
          const variant = getShareStatusVariant(status);
          return (
            <Badge variant={variant} className="text-xs gap-1 capitalize whitespace-nowrap">
              {getStatusIcon(status)}
              {t(`dataTable.status.${status}`)}
            </Badge>
          );
        },
        enableSorting: false,
      },
      {
        id: "access",
        header: t("dataTable.columns.access"),
        cell: ({ row }) => {
          const share = row.original;
          return share.requires_password ? (
            <Badge variant="secondary" className="text-xs gap-1">
              <IconLock className="h-3 w-3" />
              {t("sharesList.password")}
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs gap-1">
              <IconWorld className="h-3 w-3" />
              {t("sharesList.public")}
            </Badge>
          );
        },
        enableSorting: false,
      },
      {
        id: "expires_at",
        accessorKey: "expires_at",
        header: ({ column }) => <SortableHeader column={column}>{t("dataTable.columns.expires")}</SortableHeader>,
        cell: ({ row }) => {
          const status = getShareStatus(row.original);
          if (status === "revoked") return <span className="text-muted-foreground">-</span>;
          return (
            <span className="text-sm text-muted-foreground whitespace-nowrap">
              {getExpirationLabel(row.original.expires_at, t)}
            </span>
          );
        },
        sortingFn: (rowA, rowB) => {
          const dateA = rowA.original.expires_at;
          const dateB = rowB.original.expires_at;
          if (!dateA && !dateB) return 0;
          if (!dateA) return 1;
          if (!dateB) return -1;
          return new Date(dateA).getTime() - new Date(dateB).getTime();
        },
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
          const share = row.original;
          const status = getShareStatus(share);
          const isActive = status === "active";
          const isShareRevoking = isRevoking === share.id;
          const isShareDeleting = isDeleting === share.id;

          return (
            <div className="flex items-center justify-center gap-1">
              {share.short_code && (
                <>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCopyLink?.(share.short_code!);
                        }}
                      >
                        <IconCopy className="h-4 w-4" />
                        <span className="sr-only">{t("shareCard.copyLink")}</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="top"><p>{t("shareCard.copyLink")}</p></TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
                        <Link
                          href={`/share/${share.short_code}`}
                          target="_blank"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <IconExternalLink className="h-4 w-4" />
                          <span className="sr-only">{t("shareCard.openLink")}</span>
                        </Link>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="top"><p>{t("shareCard.openLink")}</p></TooltipContent>
                  </Tooltip>
                </>
              )}
              {isActive ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      disabled={isShareRevoking}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRevoke?.(share.id);
                      }}
                    >
                      {isShareRevoking ? (
                        <IconLoader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <IconLinkOff className="h-4 w-4" />
                      )}
                      <span className="sr-only">{t("dataTable.actions.revoke")}</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top"><p>{t("dataTable.actions.revoke")}</p></TooltipContent>
                </Tooltip>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={isRegenerating === share.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRegenerate?.(share.id);
                      }}
                    >
                      {isRegenerating === share.id ? (
                        <IconLoader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <IconRefresh className="h-4 w-4" />
                      )}
                      <span className="sr-only">{t("shares.regenerate")}</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top"><p>{t("shares.regenerate")}</p></TooltipContent>
                </Tooltip>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:bg-destructive/10"
                    disabled={isShareDeleting}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete?.(share.id);
                    }}
                  >
                    {isShareDeleting ? (
                      <IconLoader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <IconTrash className="h-4 w-4" />
                    )}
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
    [onRevoke, onDelete, onCopyLink, onRegenerate, isRevoking, isDeleting, isRegenerating, t, locale]
  );

  const table = useReactTable({
    data: shares,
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
                    const target = e.target as HTMLElement;
                    if (target.closest("button, a, input, [role='checkbox']")) return;
                    router.push(`/dashboard/shares/${row.original.id}`);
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
                  {t("sharesList.emptyTitle")}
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
