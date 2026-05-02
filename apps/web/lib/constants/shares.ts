import type { FilterOption } from "@/components/list-toolbar";

export const SHARE_EXPIRATION_OPTIONS = [
  { value: "24h", label: "24 hours", ms: 86400000 },
  { value: "7d", label: "7 days", ms: 604800000 },
  { value: "30d", label: "30 days", ms: 2592000000 },
  { value: "90d", label: "90 days", ms: 7776000000 },
  { value: "never", label: "Never expires", ms: null },
] as const;

export type ExpirationOption = (typeof SHARE_EXPIRATION_OPTIONS)[number];

export const ACCESS_TYPE_OPTIONS = [
  { value: "public", label: "Anyone with link", icon: "IconWorld" },
  { value: "password", label: "Password protected", icon: "IconLock" },
] as const;

export type AccessTypeOption = (typeof ACCESS_TYPE_OPTIONS)[number];

export const SHARE_STATUS_TABS: FilterOption[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "expired", label: "Expired" },
  { value: "revoked", label: "Revoked" },
];

export const SHARE_SORT_OPTIONS: FilterOption[] = [
  { value: "created_desc", label: "Newest First" },
  { value: "created_asc", label: "Oldest First" },
  { value: "views_desc", label: "Most Views" },
  { value: "views_asc", label: "Least Views" },
  { value: "expires_asc", label: "Expiring Soon" },
];

/** Generate expiration date from option value */
export function getExpirationDate(optionValue: string): Date | null {
  const option = SHARE_EXPIRATION_OPTIONS.find((o) => o.value === optionValue);
  if (!option || option.ms === null) {
    return null;
  }
  return new Date(Date.now() + option.ms);
}

/** Get human-readable expiration text (locale-aware) */
export function getExpirationLabel(
  expiresAt: Date | string | null,
  t?: (key: string) => string
): string {
  if (!expiresAt) {
    return t ? t("shareExpiration.never") : "Never";
  }

  const date = typeof expiresAt === "string" ? new Date(expiresAt) : expiresAt;
  const now = new Date();

  if (date < now) {
    return t ? t("shareExpiration.expired") : "Expired";
  }

  const diffMs = date.getTime() - now.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

  if (diffHours < 24) {
    if (t) {
      return diffHours === 1
        ? t("shareExpiration.hour")
        : t("shareExpiration.hours").replace("{count}", String(diffHours));
    }
    return `${diffHours} hour${diffHours === 1 ? "" : "s"}`;
  }
  if (diffDays < 7) {
    if (t) {
      return diffDays === 1
        ? t("shareExpiration.day")
        : t("shareExpiration.days").replace("{count}", String(diffDays));
    }
    return `${diffDays} day${diffDays === 1 ? "" : "s"}`;
  }
  if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    if (t) {
      return weeks === 1
        ? t("shareExpiration.week")
        : t("shareExpiration.weeks").replace("{count}", String(weeks));
    }
    return `${weeks} week${weeks === 1 ? "" : "s"}`;
  }
  if (diffDays < 365) {
    // Average month is 30.44 days. Math.floor with 30 mis-counted: a 90-day
    // share showed as "2 months" because diffDays often resolves to 89
    // (clock advanced past the moment of creation), and floor(89/30) = 2.
    // Using the accurate average + Math.round yields 3 for 89-91 days.
    const months = Math.max(1, Math.round(diffDays / 30.44));
    if (t) {
      return months === 1
        ? t("shareExpiration.month")
        : t("shareExpiration.months").replace("{count}", String(months));
    }
    return `${months} month${months === 1 ? "" : "s"}`;
  }

  return date.toLocaleDateString();
}

/** Get share status badge variant */
export function getShareStatusVariant(
  status: "active" | "expired" | "revoked"
): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "active":
      return "default";
    case "expired":
      return "secondary";
    case "revoked":
      return "destructive";
    default:
      return "outline";
  }
}
