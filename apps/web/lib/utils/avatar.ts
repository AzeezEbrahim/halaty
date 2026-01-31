/**
 * Generate a DiceBear avatar URL using the Lorelei style
 * @param seed - A unique identifier (e.g., user id, email, or name) for consistent avatars
 * @returns The DiceBear avatar URL
 */
export function getDiceBearAvatar(seed: string): string {
  // Encode the seed to handle special characters
  const encodedSeed = encodeURIComponent(seed);
  return `https://api.dicebear.com/9.x/lorelei/svg?seed=${encodedSeed}`;
}

/**
 * Get avatar URL with fallback to DiceBear
 * @param avatarUrl - The user's custom avatar URL (can be null/undefined)
 * @param seed - A unique identifier for the fallback avatar
 * @returns The avatar URL (custom or DiceBear fallback)
 */
export function getAvatarUrl(
  avatarUrl: string | null | undefined,
  seed: string
): string {
  if (avatarUrl) return avatarUrl;
  return getDiceBearAvatar(seed);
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
