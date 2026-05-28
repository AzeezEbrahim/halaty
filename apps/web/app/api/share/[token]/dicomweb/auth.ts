/**
 * Shared authentication for share-based DICOMweb API routes.
 *
 * Validates the share token, checks expiry/status, and returns
 * an admin Supabase client plus the set of allowed StudyInstanceUIDs.
 */

import { NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";
import { checkShareAccess } from "@/lib/share/access";
import {
  checkCaseStudyShareEligibility,
  revokeShareById,
} from "@/lib/queries/share-eligibility";
import type { ProfileVisibility } from "@/lib/share/profile-visibility";

type AdminSupabaseClient = Awaited<ReturnType<typeof createAdminClient>>;

interface ShareAuthResult {
  supabase: AdminSupabaseClient;
  shareId: string;
  caseStudyId: string;
  allowedStudyInstanceUids: Set<string>;
  /**
   * Map of `study_instance_uid` → the SPECIFIC `imaging_studies.id` row
   * that this share's case study points at.
   *
   * Why this exists: there's no UNIQUE constraint on
   * `imaging_studies.study_instance_uid`, so the same UID can appear on
   * multiple rows (orphan rows from re-uploads, the duplicate-replace
   * flow, or cross-profile uploads of the same scan). Looking up "the
   * study" by `.eq(study_instance_uid).single()` errors when there's
   * more than one match and the route silently returns []. Routes that
   * need the study row must use this map instead.
   */
  studyIdByUid: Map<string, string>;
  /** The shared case study's profile-visibility (for redacting DICOM patient tags). */
  profileVisibility: ProfileVisibility | null;
}

export async function authenticateShareDicomweb(
  token: string,
  request: Request
): Promise<ShareAuthResult | NextResponse> {
  const supabase = await createAdminClient();

  // Find share by token or short code
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let { data: share, error: shareError } = await (supabase as any)
    .from("shares")
    .select("id, status, requires_password, password_hash, expires_at, case_study_id")
    .eq("share_token", token)
    .single();

  if (shareError || !share) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: shareByCode, error: codeError } = await (supabase as any)
      .from("shares")
      .select("id, status, requires_password, password_hash, expires_at, case_study_id")
      .eq("short_code", token.toLowerCase())
      .single();

    if (codeError || !shareByCode) {
      return NextResponse.json({ error: "Share not found" }, { status: 404 });
    }
    share = shareByCode;
  }

  // Check status
  if (share.status === "revoked") {
    return NextResponse.json({ error: "Share revoked" }, { status: 410 });
  }

  const now = new Date();
  if (share.expires_at && new Date(share.expires_at) < now) {
    return NextResponse.json({ error: "Share expired" }, { status: 410 });
  }

  // Over-limit case-study gate. Same defense-in-depth as the main share
  // route — covers all DICOMweb sub-routes via this single chokepoint.
  {
    const eligibility = await checkCaseStudyShareEligibility(share.case_study_id);
    if (!eligibility.eligible) {
      await revokeShareById(share.id);
      return NextResponse.json(
        { error: "This share is no longer available", code: "OVERLIMIT" },
        { status: 410 },
      );
    }
  }

  // Password gate: proof cookie (set by verify-password) or X-Share-Password
  // header. No query-string password. Unified per-share + per-IP rate limit.
  const access = await checkShareAccess(share, request);
  if (!access.ok) {
    return NextResponse.json({ error: access.error }, { status: access.status });
  }

  // Get allowed study instance UIDs AND the exact study_id each one
  // refers to. Selecting `imaging_studies(id, study_instance_uid)` lets
  // us pin the lookup to the row this case study points at, instead of
  // trusting `study_instance_uid` to be unique (it isn't — see the
  // comment on `studyIdByUid` in `ShareAuthResult`).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: items } = await (supabase as any)
    .from("case_study_items")
    .select("imaging_study:imaging_studies(id, study_instance_uid)")
    .eq("case_study_id", share.case_study_id)
    .not("imaging_study_id", "is", null);

  const allowedStudyInstanceUids = new Set<string>();
  const studyIdByUid = new Map<string, string>();
  if (items) {
    for (const item of items) {
      const uid = item.imaging_study?.study_instance_uid as string | undefined;
      const id = item.imaging_study?.id as string | undefined;
      if (uid && id) {
        allowedStudyInstanceUids.add(uid);
        // First write wins. If the case study somehow points at two
        // different `imaging_studies.id` rows that share the same UID
        // (data integrity drift), serving the first match is fine —
        // both should hold the same OHIF-visible content anyway.
        if (!studyIdByUid.has(uid)) studyIdByUid.set(uid, id);
      }
    }
  }

  // Case study's profile-visibility — used to redact DICOM patient-identity
  // tags (name/DOB/sex) in share responses, matching the on-page/PDF redaction.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: csVis } = await (supabase as any)
    .from("case_studies")
    .select("profile_visibility")
    .eq("id", share.case_study_id)
    .single();

  return {
    supabase,
    shareId: share.id as string,
    caseStudyId: share.case_study_id as string,
    allowedStudyInstanceUids,
    studyIdByUid,
    profileVisibility: (csVis?.profile_visibility ?? null) as ProfileVisibility | null,
  };
}
