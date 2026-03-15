"use client";

import { type Table } from "@tanstack/react-table";
import {
  IconChevronLeft,
  IconChevronRight,
  IconChevronsLeft,
  IconChevronsRight,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { useLocale } from "@/components/providers/locale-provider";

interface TablePaginationProps<TData> {
  table: Table<TData>;
  hideSelectionSummary?: boolean;
}

export function TablePagination<TData>({ table, hideSelectionSummary = false }: TablePaginationProps<TData>) {
  const { t } = useLocale();

  return (
    <div className="flex flex-col gap-3 px-2 py-4 sm:flex-row sm:items-center sm:justify-between">
      {hideSelectionSummary ? (
        <div className="hidden sm:block" />
      ) : (
        <div className="hidden text-sm text-muted-foreground sm:block">
          {t("dataTable.pagination.selected")
            .replace("{selected}", String(table.getFilteredSelectedRowModel().rows.length))
            .replace("{total}", String(table.getFilteredRowModel().rows.length))}
        </div>
      )}
      <div className="flex items-center justify-between gap-4 sm:gap-6">
        <div className="hidden items-center gap-2 sm:flex">
          <Label htmlFor="rows-per-page" className="text-sm font-medium whitespace-nowrap">
            {t("dataTable.pagination.rowsPerPage")}
          </Label>
          <Select
            value={String(table.getState().pagination.pageSize)}
            onValueChange={(value) => table.setPageSize(Number(value))}
          >
            <SelectTrigger id="rows-per-page" className="h-8 w-[70px]">
              <SelectValue placeholder={String(table.getState().pagination.pageSize)} />
            </SelectTrigger>
            <SelectContent side="top">
              {[10, 20, 30, 50].map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-center text-sm font-medium whitespace-nowrap">
          {t("dataTable.pagination.pageOf")
            .replace("{page}", String(table.getState().pagination.pageIndex + 1))
            .replace("{total}", String(table.getPageCount()))}
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
          >
            <span className="sr-only">{t("dataTable.pagination.firstPage")}</span>
            <IconChevronsLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <span className="sr-only">{t("dataTable.pagination.previousPage")}</span>
            <IconChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <span className="sr-only">{t("dataTable.pagination.nextPage")}</span>
            <IconChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => table.setPageIndex(table.getPageCount() - 1)}
            disabled={!table.getCanNextPage()}
          >
            <span className="sr-only">{t("dataTable.pagination.lastPage")}</span>
            <IconChevronsRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
