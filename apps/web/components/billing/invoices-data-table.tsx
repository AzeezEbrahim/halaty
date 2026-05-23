"use client";

import * as React from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type PaginationState,
} from "@tanstack/react-table";
import {
  IconArrowDown,
  IconArrowUp,
  IconArrowsUpDown,
  IconDownload,
  IconFileInvoice,
  IconSearch,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import type { BillingDocumentListItem } from "@/lib/billing-documents";
import { useLocale } from "@/components/providers/locale-provider";
import { TablePagination } from "@/components/shared/table-pagination";

interface InvoicesDataTableProps {
  invoices: BillingDocumentListItem[];
}

function formatDate(dateString: string | null, locale: string = "en"): string {
  if (!dateString) return "N/A";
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

export function InvoicesDataTable({ invoices }: InvoicesDataTableProps) {
  const { t, locale } = useLocale();
  const [sorting, setSorting] = React.useState<SortingState>([{ id: "createdAt", desc: true }]);
  const [pagination, setPagination] = React.useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [globalFilter, setGlobalFilter] = React.useState("");
  const deferredFilter = React.useDeferredValue(globalFilter);

  const resolvePlanLabel = React.useCallback((invoice: BillingDocumentListItem) => {
    if (invoice.planTier) {
      return t(`billing.plans.${invoice.planTier}`);
    }

    if (invoice.productName) {
      return invoice.productName;
    }

    return t("settings.billingPage.unknownPlan");
  }, [t]);

  const resolvePlanMeta = React.useCallback((invoice: BillingDocumentListItem) => {
    if (invoice.billingCycle) {
      return t(`billing.${invoice.billingCycle}`);
    }

    if (invoice.sourceType === "payment") {
      return t("settings.billingPage.paymentRecord");
    }

    return t("settings.billingPage.invoiceRecord");
  }, [t]);

  const resolveReference = React.useCallback((invoice: BillingDocumentListItem) => {
    if (invoice.sourceType === "payment") {
      return invoice.id;
    }

    return `#${invoice.number}`;
  }, []);

  const filteredInvoices = React.useMemo(() => {
    const normalizedSearch = deferredFilter.trim().toLowerCase();

    return invoices.filter((invoice) => {
      if (!normalizedSearch) return true;

      const haystack = [
        invoice.id,
        invoice.number,
        invoice.status,
        invoice.amountFormatted,
        resolvePlanLabel(invoice),
        resolvePlanMeta(invoice),
        invoice.billedTo ?? "",
      ].join(" ").toLowerCase();

      return haystack.includes(normalizedSearch);
    });
  }, [deferredFilter, invoices, resolvePlanLabel, resolvePlanMeta]);

  const columns = React.useMemo<ColumnDef<BillingDocumentListItem>[]>(
    () => [
      {
        accessorKey: "number",
        header: ({ column }) => (
          <SortableHeader column={column}>{t("settings.billingPage.reference")}</SortableHeader>
        ),
        cell: ({ row }) => {
          const invoice = row.original;

          return (
            <div className="min-w-[180px]">
              <div className="font-mono text-sm font-medium">{resolveReference(invoice)}</div>
            </div>
          );
        },
      },
      {
        id: "plan",
        accessorFn: (row) => `${resolvePlanLabel(row)} ${resolvePlanMeta(row)}`,
        header: ({ column }) => (
          <SortableHeader column={column}>{t("settings.billingPage.invoicePlan")}</SortableHeader>
        ),
        cell: ({ row }) => {
          const invoice = row.original;

          return (
            <div className="min-w-[180px]">
              <div className="text-sm font-medium">{resolvePlanLabel(invoice)}</div>
              <div className="text-xs text-muted-foreground">{resolvePlanMeta(invoice)}</div>
            </div>
          );
        },
      },
      {
        accessorKey: "createdAt",
        header: ({ column }) => (
          <SortableHeader column={column}>{t("settings.billingPage.invoiceDate")}</SortableHeader>
        ),
        cell: ({ row }) => (
          <div className="text-sm text-muted-foreground">
            {formatDate(row.original.createdAt, locale)}
          </div>
        ),
      },
      {
        accessorKey: "amountFormatted",
        header: ({ column }) => (
          <SortableHeader column={column}>{t("settings.billingPage.invoiceAmount")}</SortableHeader>
        ),
        cell: ({ row }) => <div className="text-sm font-medium">{row.original.amountFormatted}</div>,
      },
      {
        id: "actions",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex justify-end">
            {row.original.documentUrl && (
              <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                <a href={row.original.documentUrl} target="_blank" rel="noreferrer">
                  <IconDownload className="h-4 w-4" />
                  <span className="sr-only">{t("settings.billingPage.downloadReceipt")}</span>
                </a>
              </Button>
            )}
          </div>
        ),
      },
    ],
    [locale, resolvePlanLabel, resolvePlanMeta, resolveReference, t]
  );

  const table = useReactTable({
    data: filteredInvoices,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    state: {
      sorting,
      pagination,
    },
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 border-b px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <IconSearch className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={globalFilter}
            onChange={(event) => {
              setGlobalFilter(event.target.value);
              table.setPageIndex(0);
            }}
            className="ps-9"
            placeholder={t("settings.billingPage.searchBillingHistory")}
          />
        </div>
      </div>

      {filteredInvoices.length === 0 ? (
        <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 px-6 py-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border bg-muted/40">
            <IconFileInvoice className="h-6 w-6 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <p className="font-medium">{t("settings.billingPage.noInvoices")}</p>
            <p className="text-sm text-muted-foreground">
              {deferredFilter
                ? t("empty.tryDifferent")
                : t("settings.billingPage.invoiceEmptyDescription")}
            </p>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto">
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
              {table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="border-t px-4">
            <TablePagination table={table} hideSelectionSummary />
          </div>
        </div>
      )}
    </div>
  );
}
