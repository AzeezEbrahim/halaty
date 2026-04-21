import type { FilterOption } from "@/components/list-toolbar";

export const SHARE_STATUS_OPTIONS: FilterOption[] = [
  { value: "all", label: "All Status" },
  { value: "shared", label: "Shared" },
  { value: "not_shared", label: "Not Shared" },
  { value: "expired", label: "Expired" },
];

export const SORT_OPTIONS: FilterOption[] = [
  { value: "created_desc", label: "Newest First" },
  { value: "created_asc", label: "Oldest First" },
  { value: "title_asc", label: "Title A-Z" },
  { value: "title_desc", label: "Title Z-A" },
  { value: "updated_desc", label: "Recently Updated" },
];

export const ITEMS_PER_PAGE_OPTIONS = [10, 25, 50, 100] as const;

export const DEFAULT_ITEMS_PER_PAGE = 25;
