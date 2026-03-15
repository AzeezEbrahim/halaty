"use client";

import * as React from "react";
import { IconSearch, IconX, IconFilter, IconTrash } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { Input } from "@workspace/ui/components/input";
import { Button } from "@workspace/ui/components/button";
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
import { ViewToggle, type ViewMode } from "@/components/view-toggle";
import { useLocale } from "@/components/providers/locale-provider";

export interface FilterOption {
  value: string;
  label: string;
}

export interface ListToolbarProps {
  // Search
  searchPlaceholder?: string;
  searchValue: string;
  onSearchChange: (value: string) => void;

  // Primary filter (always visible select)
  primaryFilter?: {
    value: string;
    options: FilterOption[];
    placeholder?: string;
    onChange: (value: string) => void;
    className?: string;
  };

  // Advanced filters (rendered in popover)
  advancedFilters?: React.ReactNode;
  advancedFiltersTitle?: string;
  advancedFiltersDescription?: string;
  activeAdvancedFilterCount?: number;

  // Clear all
  onClearFilters?: () => void;
  hasActiveFilters?: boolean;

  // View toggle
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;

  // Optional: Hide view toggle
  hideViewToggle?: boolean;

  // Selection state (for bulk actions)
  selectedCount?: number;
  onClearSelection?: () => void;
  onBulkDelete?: () => void;

  // Extra content rendered below the toolbar row (e.g. mini-player)
  children?: React.ReactNode;

  className?: string;
}

export function ListToolbar({
  searchPlaceholder = "Search...",
  searchValue,
  onSearchChange,
  primaryFilter,
  advancedFilters,
  advancedFiltersTitle = "Filters",
  advancedFiltersDescription,
  activeAdvancedFilterCount = 0,
  onClearFilters,
  hasActiveFilters = false,
  viewMode,
  onViewModeChange,
  hideViewToggle = false,
  selectedCount = 0,
  onClearSelection,
  onBulkDelete,
  children,
  className,
}: ListToolbarProps) {
  const { t } = useLocale();
  const [localSearch, setLocalSearch] = React.useState(searchValue);
  const debouncedSearchRef = React.useRef<NodeJS.Timeout | null>(null);

  // Sync local search with external value when it changes externally
  React.useEffect(() => {
    setLocalSearch(searchValue);
  }, [searchValue]);

  // Debounced search with 300ms delay
  const handleSearchChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setLocalSearch(value);

      if (debouncedSearchRef.current) {
        clearTimeout(debouncedSearchRef.current);
      }

      debouncedSearchRef.current = setTimeout(() => {
        onSearchChange(value);
      }, 300);
    },
    [onSearchChange]
  );

  // Cleanup timeout on unmount
  React.useEffect(() => {
    return () => {
      if (debouncedSearchRef.current) {
        clearTimeout(debouncedSearchRef.current);
      }
    };
  }, []);

  // Handle Enter key for immediate search
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (debouncedSearchRef.current) {
      clearTimeout(debouncedSearchRef.current);
    }
    onSearchChange(localSearch);
  };

  // Clear search
  const handleClearSearch = () => {
    if (debouncedSearchRef.current) {
      clearTimeout(debouncedSearchRef.current);
    }
    setLocalSearch("");
    onSearchChange("");
  };

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap gap-3 items-center justify-between">
      {/* Left side: Search and filters */}
      <div className="flex flex-wrap gap-3 items-center flex-1 min-w-0">
        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[140px] max-w-sm">
          <IconSearch className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder={searchPlaceholder}
            value={localSearch}
            onChange={handleSearchChange}
            className="ps-9 pe-9"
          />
          {localSearch && (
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

        {/* Primary Filter */}
        {primaryFilter && (
          <Select value={primaryFilter.value} onValueChange={primaryFilter.onChange}>
            <SelectTrigger className={cn("w-full sm:w-[140px]", primaryFilter.className)}>
              <SelectValue placeholder={primaryFilter.placeholder} />
            </SelectTrigger>
            <SelectContent>
              {primaryFilter.options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {/* Advanced Filters Popover */}
        {advancedFilters && (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="gap-2">
                <IconFilter className="h-4 w-4" />
                {t("common.filter")}
                {activeAdvancedFilterCount > 0 && (
                  <Badge variant="secondary" className="ms-1 h-5 px-1.5">
                    {activeAdvancedFilterCount}
                  </Badge>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80" align="start">
              <div className="grid gap-4">
                {(advancedFiltersTitle || advancedFiltersDescription) && (
                  <div className="space-y-2">
                    {advancedFiltersTitle && (
                      <h4 className="font-medium leading-none">{advancedFiltersTitle}</h4>
                    )}
                    {advancedFiltersDescription && (
                      <p className="text-sm text-muted-foreground">
                        {advancedFiltersDescription}
                      </p>
                    )}
                  </div>
                )}
                {advancedFilters}
              </div>
            </PopoverContent>
          </Popover>
        )}

        {/* Clear All Filters */}
        {hasActiveFilters && onClearFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
            className="gap-1"
          >
            <IconX className="h-4 w-4" />
            {t("filters.clear")}
          </Button>
        )}
      </div>

      {/* Right side: Bulk actions and View toggle */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Bulk actions - shown when items are selected */}
        {selectedCount > 0 && (
          <>
            <span className="text-xs sm:text-sm text-muted-foreground whitespace-nowrap">
              {selectedCount} {t("common.selected")}
            </span>
            {onClearSelection && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onClearSelection}
                className="h-8 px-2"
              >
                <IconX className="h-3.5 w-3.5 sm:me-1" />
                <span className="hidden sm:inline">{t("filters.clear")}</span>
              </Button>
            )}
            {onBulkDelete && (
              <Button
                variant="destructive"
                size="sm"
                onClick={onBulkDelete}
                className="h-8 px-2 sm:px-3"
              >
                <IconTrash className="h-4 w-4 sm:me-1" />
                <span className="hidden sm:inline">{t("common.delete")}</span>
              </Button>
            )}
          </>
        )}
        {!hideViewToggle && (
          <ViewToggle view={viewMode} onViewChange={onViewModeChange} />
        )}
      </div>
      </div>
      {children}
    </div>
  );
}
