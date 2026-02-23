"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { IconSearch, IconX, IconFilter } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Input } from "@workspace/ui/components/input";
import { Button } from "@workspace/ui/components/button";
import { DatePicker } from "@workspace/ui/components/date-picker";
import { Badge } from "@workspace/ui/components/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { Label } from "@workspace/ui/components/label";
import { IMAGING_MODALITY_OPTIONS } from "@/lib/constants/imaging";
import { useLocale } from "@/components/providers/locale-provider";

interface ImagingFiltersProps {
  className?: string;
}

export function ImagingFilters({ className }: ImagingFiltersProps) {
  const { t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [search, setSearch] = React.useState(
    searchParams.get("search") ?? ""
  );
  const [modality, setModality] = React.useState(
    searchParams.get("modality") ?? "all"
  );
  const [dateFrom, setDateFrom] = React.useState(
    searchParams.get("dateFrom") ?? ""
  );
  const [dateTo, setDateTo] = React.useState(
    searchParams.get("dateTo") ?? ""
  );

  const activeFilterCount = React.useMemo(() => {
    let count = 0;
    if (modality && modality !== "all") count++;
    if (dateFrom) count++;
    if (dateTo) count++;
    return count;
  }, [modality, dateFrom, dateTo]);

  const updateFilters = React.useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());

      Object.entries(updates).forEach(([key, value]) => {
        if (value && value !== "all") {
          params.set(key, value);
        } else {
          params.delete(key);
        }
      });

      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateFilters({ search: search || null });
  };

  const handleClearSearch = () => {
    setSearch("");
    updateFilters({ search: null });
  };

  const handleModalityChange = (value: string) => {
    setModality(value);
    updateFilters({ modality: value });
  };

  const handleDateChange = (key: "dateFrom" | "dateTo", value: string) => {
    if (key === "dateFrom") {
      setDateFrom(value);
    } else {
      setDateTo(value);
    }
    updateFilters({ [key]: value || null });
  };

  const handleClearFilters = () => {
    setSearch("");
    setModality("all");
    setDateFrom("");
    setDateTo("");
    router.push(pathname);
  };

  const hasAnyFilters =
    search || modality !== "all" || dateFrom || dateTo;

  // Translate modality options
  const modalityOptions = React.useMemo(() => {
    return IMAGING_MODALITY_OPTIONS.map((m) => ({
      value: m.value,
      label: m.value === "all" ? t("filters.allModalities") : t(`modalities.${m.value}`) || m.label,
    }));
  }, [t]);

  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-center", className)}>
      {/* Search */}
      <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-sm">
        <IconSearch className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder={t("filters.searchImaging")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="ps-9 pe-9"
        />
        {search && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute end-1 top-1/2 h-7 w-7 -translate-y-1/2"
            onClick={handleClearSearch}
          >
            <IconX className="h-4 w-4" />
            <span className="sr-only">{t("filters.clearSearch")}</span>
          </Button>
        )}
      </form>

      {/* Modality Select */}
      <Select value={modality} onValueChange={handleModalityChange}>
        <SelectTrigger className="w-full sm:w-[160px]">
          <SelectValue placeholder={t("filters.modality")} />
        </SelectTrigger>
        <SelectContent>
          {modalityOptions.map((m) => (
            <SelectItem key={m.value} value={m.value}>
              {m.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Date Filters Popover */}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="gap-2">
            <IconFilter className="h-4 w-4" />
            {t("filters.dateFilter")}
            {activeFilterCount > 0 && (
              <Badge variant="secondary" className="ms-1 h-5 px-1.5">
                {activeFilterCount}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80" align="end">
          <div className="grid gap-4">
            <div className="space-y-2">
              <h4 className="font-medium leading-none">{t("filters.filterByDate")}</h4>
              <p className="text-sm text-muted-foreground">
                {t("filters.filterStudiesDesc")}
              </p>
            </div>
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="dateFrom">{t("filters.from")}</Label>
                <DatePicker
                  id="dateFrom"
                  value={dateFrom}
                  onChange={(value) => handleDateChange("dateFrom", value)}
                  placeholder={t("common.from")}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="dateTo">{t("filters.to")}</Label>
                <DatePicker
                  id="dateTo"
                  value={dateTo}
                  onChange={(value) => handleDateChange("dateTo", value)}
                  placeholder={t("common.to")}
                />
              </div>
            </div>
          </div>
        </PopoverContent>
      </Popover>

      {/* Clear All */}
      {hasAnyFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={handleClearFilters}
          className="gap-1"
        >
          <IconX className="h-4 w-4" />
          {t("filters.clear")}
        </Button>
      )}
    </div>
  );
}
