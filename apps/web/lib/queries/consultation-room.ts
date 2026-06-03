import "server-only";
import { createAdminClient } from "@workspace/supabase/server";

export interface ConsultationShareRow {
  id: string;
  case_study_id: string;
  short_code: string;
  share_token: string;
  status: "active" | "revoked" | "expired";
  expires_at: string | null;
  requires_password: boolean;
  room_enabled: boolean;
  room_name: string | null;
  case_study: {
    id: string;
    title: string;
    profile_id: string;
    profile: {
      id: string;
      user_id: string;
    } | null;
  } | null;
}

/**
 * Look up a share by EITHER its long share_token OR its short_code (matches
 * the existing `/api/share/[token]` lookup — both forms are valid in URLs).
 * Joined down to the owning user_id for ownership checks. Service-role
 * client because public flows (doctor) hit this endpoint anonymously and
 * patient flows need consistent traversal through profiles → users.
 */
export async function getShareByToken(
  tokenOrCode: string,
): Promise<ConsultationShareRow | null> {
  if (!tokenOrCode) return null;
  // Both share_token and short_code are drawn from [A-Za-z0-9_-] (see
  // generateShareToken / generateShortCode + slugifyName). Reject anything
  // else early — it can't be a valid identifier, and it keeps the value safe
  // to interpolate into the PostgREST .or() filter below (no filter
  // metacharacters — , . ( ) — can appear).
  if (!/^[A-Za-z0-9_-]+$/.test(tokenOrCode)) return null;

  const admin = await createAdminClient();
  const select =
    "id, case_study_id, short_code, share_token, status, expires_at, requires_password, room_enabled, room_name, case_study:case_studies!inner(id, title, profile_id, profile:profiles!inner(id, user_id))";

  // Single round-trip: match the long share_token (case-sensitive) OR the
  // short_code (stored lowercase). Previously this was two sequential queries
  // and the first (share_token) always missed for short_code URLs, adding a
  // wasted DB round-trip to every consultation-room poll.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (admin as any)
    .from("shares")
    .select(select)
    .or(`share_token.eq.${tokenOrCode},short_code.eq.${tokenOrCode.toLowerCase()}`)
    .limit(1)
    .maybeSingle();
  return (data as ConsultationShareRow | null) ?? null;
}

/**
 * True iff the share is currently active and not past its expiry.
 */
export function isShareLive(share: ConsultationShareRow): boolean {
  if (share.status !== "active") return false;
  if (share.expires_at && new Date(share.expires_at).getTime() < Date.now()) {
    return false;
  }
  return true;
}

/**
 * Resolve the patient (case study owner) for an authenticated request.
 * Returns null when the auth user doesn't own the case study behind the
 * share. Used to gate patient-only endpoints (enable/disable/regenerate).
 */
export async function ownsShare(
  share: ConsultationShareRow,
  authUserId: string,
): Promise<boolean> {
  const admin = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userRow } = await (admin as any)
    .from("users")
    .select("id")
    .eq("external_auth_id", authUserId)
    .single();
  if (!userRow) return false;
  return share.case_study?.profile?.user_id === userRow.id;
}

/**
 * Tier gate — paid plans only (Basic + Family). Mirrors the voice-token
 * route's logic so consultation rooms have the same monetization gate as
 * AI voice chat.
 */
export async function patientCanUseConsultation(
  authUserId: string,
): Promise<{ allowed: true } | { allowed: false; reason: string }> {
  const admin = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userRow } = await (admin as any)
    .from("users")
    .select("id")
    .eq("external_auth_id", authUserId)
    .single();
  if (!userRow) return { allowed: false, reason: "User not found" };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: sub } = await (admin as any)
    .from("subscriptions")
    .select("tier, status")
    .eq("user_id", userRow.id)
    .single();
  if (!sub || sub.tier === "free") {
    return { allowed: false, reason: "UPGRADE_REQUIRED" };
  }
  return { allowed: true };
}
