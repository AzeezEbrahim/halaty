"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { IconSearch, IconX, IconFilter } from "@tabler/icons-react";
import { Input } from "@workspace/ui/components/input";
import { Button } from "@workspace/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Badge } from "@workspace/ui/components/badge";
import { cn } from "@workspace/ui/lib/utils";
import { MEDICATION_STATUS_OPTIONS } from "@/lib/constants/medications";
import { useLocale } from "@/components/providers/locale-provider";

interface MedicationFiltersProps {
  className?: string;
}

export function MedicationFilters({ className }: MedicationFiltersProps) {
  const { t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const currentStatus = searchParams.get("status") ?? "all";
  const currentSearch = searchParams.get("search") ?? "";

  const [searchValue, setSearchValue] = React.useState(currentSearch);

  // Update URL with new params
  const updateParams = React.useCallback(
    (key: string, value: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value && value !== "all") {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      router.push(`${pathname}?${params.toString()}`);
    },
    [pathname, router, searchParams]
  );

  // Debounced search
  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (searchValue !== currentSearch) {
        updateParams("search", searchValue || null);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchValue, currentSearch, updateParams]);

  const handleStatusChange = (value: string) => {
    updateParams("status", value === "all" ? null : value);
  };

  const handleClearFilters = () => {
    setSearchValue("");
    router.push(pathname);
  };

  const hasActiveFilters = currentStatus !== "all" || currentSearch !== "";

  // Translate status options
  const statusOptions = React.useMemo(() => {
    return MEDICATION_STATUS_OPTIONS.map((option) => ({
      value: option.value,
      label:
        option.value === "all"
          ? t("filters.allStatus")
          : option.value === "active"
            ? t("filters.activeOnly")
            : t("filters.inactiveOnly"),
    }));
  }, [t]);

  return (
    <div className={cn("flex flex-col sm:flex-row gap-4", className)}>
      {/* Search Input */}
      <div className="relative flex-1 max-w-sm">
        <IconSearch className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          type="search"
          placeholder={t("filters.searchMedications")}
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          className="ps-9 pe-9"
        />
        {searchValue && (
          <button
            type="button"
            onClick={() => setSearchValue("")}
            className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <IconX className="h-4 w-4" />
            <span className="sr-only">{t("filters.clearSearch")}</span>
          </button>
        )}
      </div>

      {/* Status Filter */}
      <Select value={currentStatus} onValueChange={handleStatusChange}>
        <SelectTrigger className="w-full sm:w-[160px]">
          <IconFilter className="me-2 h-4 w-4" />
          <SelectValue placeholder={t("filters.status")} />
        </SelectTrigger>
        <SelectContent>
          {statusOptions.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Clear Filters */}
      {hasActiveFilters && (
        <Button variant="ghost" size="sm" onClick={handleClearFilters}>
          <IconX className="me-2 h-4 w-4" />
          {t("filters.clearFilters")}
          <Badge variant="secondary" className="ms-2">
            {(currentStatus !== "all" ? 1 : 0) + (currentSearch ? 1 : 0)}
          </Badge>
        </Button>
      )}
    </div>
  );
}
