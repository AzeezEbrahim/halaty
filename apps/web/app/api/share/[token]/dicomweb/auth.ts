/**
 * Shared authentication for share-based DICOMweb API routes.
 *
 * Validates the share token, checks expiry/status, and returns
 * an admin Supabase client plus the set of allowed StudyInstanceUIDs.
 */

import { NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";
import bcrypt from "bcryptjs";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  checkCaseStudyShareEligibility,
  revokeShareById,
} from "@/lib/queries/share-eligibility";

type AdminSupabaseClient = Awaited<ReturnType<typeof createAdminClient>>;

interface ShareAuthResult {
  supabase: AdminSupabaseClient;
  shareId: string;
  caseStudyId: string;
  allowedStudyInstanceUids: Set<string>;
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

  // Check password if required
  if (share.requires_password) {
    // Rate limit: 10 attempts per 15 minutes per token
    const { allowed } = checkRateLimit(`share-pw:${token}`, { max: 10, windowSec: 900 });
    if (!allowed) {
      return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
    }

    const url = new URL(request.url);
    const password =
      request.headers.get("X-Share-Password") ||
      url.searchParams.get("password");

    if (!password || !share.password_hash) {
      return NextResponse.json({ error: "Password required" }, { status: 401 });
    }

    const isValid = await bcrypt.compare(password, share.password_hash);
    if (!isValid) {
      return NextResponse.json({ error: "Invalid password" }, { status: 401 });
    }
  }

  // Get allowed study instance UIDs from case study items
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: items } = await (supabase as any)
    .from("case_study_items")
    .select("imaging_study:imaging_studies(study_instance_uid)")
    .eq("case_study_id", share.case_study_id)
    .not("imaging_study_id", "is", null);

  const allowedStudyInstanceUids = new Set<string>();
  if (items) {
    for (const item of items) {
      if (item.imaging_study?.study_instance_uid) {
        allowedStudyInstanceUids.add(item.imaging_study.study_instance_uid);
      }
    }
  }

  return {
    supabase,
    shareId: share.id as string,
    caseStudyId: share.case_study_id as string,
    allowedStudyInstanceUids,
  };
}
