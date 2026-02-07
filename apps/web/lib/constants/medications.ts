import type { FilterOption } from "@/components/list-toolbar";

export const MEDICATION_STATUS_OPTIONS: FilterOption[] = [
  { value: "all", label: "All Status" },
  { value: "active", label: "Active Only" },
  { value: "inactive", label: "Inactive Only" },
];
