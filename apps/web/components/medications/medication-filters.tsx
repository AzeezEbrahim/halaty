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

interface MedicationFiltersProps {
  className?: string;
}

const STATUS_OPTIONS = [
  { value: "all", label: "All Status" },
  { value: "active", label: "Active Only" },
  { value: "inactive", label: "Inactive Only" },
] as const;

export function MedicationFilters({ className }: MedicationFiltersProps) {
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

  return (
    <div className={cn("flex flex-col sm:flex-row gap-4", className)}>
      {/* Search Input */}
      <div className="relative flex-1 max-w-sm">
        <IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Search medications..."
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          className="pl-9 pr-9"
        />
        {searchValue && (
          <button
            type="button"
            onClick={() => setSearchValue("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <IconX className="h-4 w-4" />
            <span className="sr-only">Clear search</span>
          </button>
        )}
      </div>

      {/* Status Filter */}
      <Select value={currentStatus} onValueChange={handleStatusChange}>
        <SelectTrigger className="w-[160px]">
          <IconFilter className="mr-2 h-4 w-4" />
          <SelectValue placeholder="Status" />
        </SelectTrigger>
        <SelectContent>
          {STATUS_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Clear Filters */}
      {hasActiveFilters && (
        <Button variant="ghost" size="sm" onClick={handleClearFilters}>
          <IconX className="mr-2 h-4 w-4" />
          Clear filters
          <Badge variant="secondary" className="ml-2">
            {(currentStatus !== "all" ? 1 : 0) + (currentSearch ? 1 : 0)}
          </Badge>
        </Button>
      )}
    </div>
  );
}
