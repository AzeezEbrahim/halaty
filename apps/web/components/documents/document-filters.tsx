"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { IconSearch, IconX, IconFilter } from "@tabler/icons-react";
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
import { Label } from "@workspace/ui/components/label";

interface DocumentFiltersProps {
  className?: string;
}

const FILE_FORMATS = [
  { value: "all", label: "All Formats" },
  { value: "pdf", label: "PDF" },
  { value: "images", label: "All Images" },
  { value: "jpg", label: "JPG" },
  { value: "png", label: "PNG" },
  { value: "webp", label: "WebP" },
  { value: "heic", label: "HEIC" },
  { value: "heif", label: "HEIF" },
  { value: "tiff", label: "TIFF" },
  { value: "gif", label: "GIF" },
  { value: "bmp", label: "BMP" },
];

// Image formats for "All Images" filter
const IMAGE_FORMATS = ["jpg", "jpeg", "png", "webp", "heic", "heif", "tiff", "gif", "bmp"];

export function DocumentFilters({ className }: DocumentFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [search, setSearch] = React.useState(
    searchParams.get("search") ?? ""
  );
  const [format, setFormat] = React.useState(
    searchParams.get("format") ?? "all"
  );
  const [dateFrom, setDateFrom] = React.useState(
    searchParams.get("dateFrom") ?? ""
  );
  const [dateTo, setDateTo] = React.useState(
    searchParams.get("dateTo") ?? ""
  );
  const [hospital, setHospital] = React.useState(
    searchParams.get("hospital") ?? ""
  );
  const [doctor, setDoctor] = React.useState(
    searchParams.get("doctor") ?? ""
  );

  const activeFilterCount = React.useMemo(() => {
    let count = 0;
    if (format && format !== "all") count++;
    if (dateFrom) count++;
    if (dateTo) count++;
    if (hospital) count++;
    if (doctor) count++;
    return count;
  }, [format, dateFrom, dateTo, hospital, doctor]);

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

  // Debounce search input with 300ms delay
  const debouncedSearchRef = React.useRef<NodeJS.Timeout | null>(null);

  const debouncedSearch = React.useCallback(
    (value: string) => {
      if (debouncedSearchRef.current) {
        clearTimeout(debouncedSearchRef.current);
      }
      debouncedSearchRef.current = setTimeout(() => {
        updateFilters({ search: value || null });
      }, 300);
    },
    [updateFilters]
  );

  // Cleanup timeout on unmount
  React.useEffect(() => {
    return () => {
      if (debouncedSearchRef.current) {
        clearTimeout(debouncedSearchRef.current);
      }
    };
  }, []);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearch(value);
    debouncedSearch(value);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Cancel debounce and search immediately on Enter
    if (debouncedSearchRef.current) {
      clearTimeout(debouncedSearchRef.current);
    }
    updateFilters({ search: search || null });
  };

  const handleClearSearch = () => {
    if (debouncedSearchRef.current) {
      clearTimeout(debouncedSearchRef.current);
    }
    setSearch("");
    updateFilters({ search: null });
  };

  const handleFormatChange = (value: string) => {
    setFormat(value);
    updateFilters({ format: value });
  };

  const handleDateChange = (key: "dateFrom" | "dateTo", value: string) => {
    if (key === "dateFrom") {
      setDateFrom(value);
    } else {
      setDateTo(value);
    }
    updateFilters({ [key]: value || null });
  };

  const handleHospitalChange = (value: string) => {
    setHospital(value);
    updateFilters({ hospital: value || null });
  };

  const handleDoctorChange = (value: string) => {
    setDoctor(value);
    updateFilters({ doctor: value || null });
  };

  const handleClearFilters = () => {
    setSearch("");
    setFormat("all");
    setDateFrom("");
    setDateTo("");
    setHospital("");
    setDoctor("");
    router.push(pathname);
  };

  const hasAnyFilters =
    search || format !== "all" || dateFrom || dateTo || hospital || doctor;

  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-center", className)}>
      {/* Search */}
      <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-sm">
        <IconSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Search documents..."
          value={search}
          onChange={handleSearchChange}
          className="pl-9 pr-9"
        />
        {search && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
            onClick={handleClearSearch}
          >
            <IconX className="h-4 w-4" />
            <span className="sr-only">Clear search</span>
          </Button>
        )}
      </form>

      {/* Format Select */}
      <Select value={format} onValueChange={handleFormatChange}>
        <SelectTrigger className="w-[140px]">
          <SelectValue placeholder="Format" />
        </SelectTrigger>
        <SelectContent>
          {FILE_FORMATS.map((f) => (
            <SelectItem key={f.value} value={f.value}>
              {f.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* More Filters Popover */}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className="gap-2">
            <IconFilter className="h-4 w-4" />
            More Filters
            {activeFilterCount > 0 && (
              <Badge variant="secondary" className="ml-1 h-5 px-1.5">
                {activeFilterCount}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-80" align="end">
          <div className="grid gap-4">
            <div className="space-y-2">
              <h4 className="font-medium leading-none">Additional Filters</h4>
              <p className="text-sm text-muted-foreground">
                Filter by date range, hospital, or doctor.
              </p>
            </div>
            <div className="grid gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="dateFrom">Date From</Label>
                <Input
                  id="dateFrom"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => handleDateChange("dateFrom", e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="dateTo">Date To</Label>
                <Input
                  id="dateTo"
                  type="date"
                  value={dateTo}
                  onChange={(e) => handleDateChange("dateTo", e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="hospital">Hospital/Clinic</Label>
                <Input
                  id="hospital"
                  type="text"
                  placeholder="Filter by hospital..."
                  value={hospital}
                  onChange={(e) => handleHospitalChange(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="doctor">Doctor</Label>
                <Input
                  id="doctor"
                  type="text"
                  placeholder="Filter by doctor..."
                  value={doctor}
                  onChange={(e) => handleDoctorChange(e.target.value)}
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
          Clear
        </Button>
      )}
    </div>
  );
}
