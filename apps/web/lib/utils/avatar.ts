export function getDiceBearAvatar(seed: string): string {
  // Encode the seed to handle special characters
  const encodedSeed = encodeURIComponent(seed);
  return `https://api.dicebear.com/9.x/lorelei/svg?seed=${encodedSeed}`;
}

// Marker for legacy rows that stored a full public Supabase URL for the
// avatars bucket (before the bucket was made private).
const PUBLIC_AVATARS_MARKER = "/storage/v1/object/public/avatars/";

/**
 * Resolve the relative storage path of an uploaded avatar from whatever is
 * stored in profiles.avatar_url, or null if the value is an external URL
 * (e.g. a DiceBear fallback) and therefore not in our private bucket.
 *
 * Handles three stored forms:
 *  - relative path:        "{authId}/{profileId}/avatar.png"  → returned as-is
 *  - legacy public URL:    ".../object/public/avatars/{path}?t=..." → extracted
 *  - external URL (DiceBear, etc.) → null (use directly)
 */
export function avatarStoragePath(
  value: string | null | undefined
): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) {
    const idx = value.indexOf(PUBLIC_AVATARS_MARKER);
    if (idx === -1) return null; // external URL (DiceBear etc.)
    return value.slice(idx + PUBLIC_AVATARS_MARKER.length).split("?")[0] ?? null;
  }
  // Already a relative storage path (strip any cache-busting query).
  return value.split("?")[0] ?? null;
}

/**
 * Get a renderable avatar URL with fallback to DiceBear.
 *
 * Uploaded photos live in a PRIVATE bucket, so they are routed through the
 * authenticated /api/avatar proxy which ownership-checks the caller and
 * redirects to a short-lived signed URL. External/DiceBear URLs are returned
 * untouched. (Public share viewers do NOT use this — the share route signs
 * avatars server-side.)
 *
 * @param avatarUrl - The value stored in profiles.avatar_url (nullable)
 * @param seed - A unique identifier for the fallback avatar
 */
export function getAvatarUrl(
  avatarUrl: string | null | undefined,
  seed: string
): string {
  if (!avatarUrl) return getDiceBearAvatar(seed);
  const path = avatarStoragePath(avatarUrl);
  if (path) return `/api/avatar?path=${encodeURIComponent(path)}`;
  return avatarUrl; // external URL (DiceBear or other)
}

/**
 * Get initials from a name (for text-based fallbacks)
 * @param firstName - First name
 * @param lastName - Last name (optional)
 * @returns 1-2 character initials
 */
export function getInitials(
  firstName: string,
  lastName?: string | null
): string {
  const first = firstName.charAt(0).toUpperCase();
  const last = lastName?.charAt(0).toUpperCase() ?? "";
  return first + last;
}
