/**
 * Share eligibility — single source of truth that decides whether a given
 * case study is allowed to be served via a public share link under the
 * owner's *current* subscription tier.
 *
 * Two over-limit conditions are checked:
 *   - records_over_limit: case_study_items count > tier's max_case_study_records
 *   - case_study_extra:   the case study is not in the user's newest
 *                         max_case_studies (i.e. they have more case studies
 *                         than their tier allows; the newest N are kept,
 *                         older ones are off-limits).
 *
 * Used by:
 *   - All public /api/share/[token]/* routes (viewer-side gate; lazily
 *     revokes the share when ineligible).
 *   - createShare server action (proactive gate at share creation).
 *   - revokeOverlimitShares() proactive sweep (runs on dashboard layout).
 *
 * The Whop "membership.deactivated" webhook already revokes all active
 * shares for downgraded users. This module is the safety net for cases
 * where that webhook didn't fire (manual DB edit, partial delivery,
 * future code paths) and for catching create-time misuse.
 */

import { createAdminClient } from "@workspace/supabase/server";

export type IneligibleReason = "records_over_limit" | "case_study_extra";

export interface ShareEligibility {
  eligible: boolean;
  reason?: IneligibleReason;
  // Diagnostics — useful for logs and any future "why is this blocked?"
  // surfacing in the dashboard. Optional because we may bail early.
  itemCount?: number;
  maxRecords?: number;
  caseStudyRank?: number; // 1 = newest
  maxCaseStudies?: number;
}

const ELIGIBLE: ShareEligibility = { eligible: true };

/**
 * Check whether a case study can be exposed via a public share under its
 * owner's current subscription. Always uses the admin client because
 * (a) it must read the owner's subscription regardless of caller and
 * (b) callers include unauthenticated public share routes.
 *
 * Returns ELIGIBLE when subscription/case-study lookups fail — we err on
 * the side of "don't break legit shares because of a transient DB error".
 * The viewer routes still apply status/expiry checks, and the create-side
 * gate is a separate trip with its own auth, so a stale eligibility "true"
 * here is contained.
 */
export async function checkCaseStudyShareEligibility(
  caseStudyId: string,
): Promise<ShareEligibility> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = (await createAdminClient()) as any;

  // 1. Owner of this case study.
  const { data: cs, error: csErr } = await supabase
    .from("case_studies")
    .select("id, created_by_user_id, created_at")
    .eq("id", caseStudyId)
    .single();
  if (csErr || !cs) return ELIGIBLE; // can't enforce what we can't read
  const ownerId = cs.created_by_user_id as string;

  // 2. Owner's tier limits + 3. all of owner's case studies (for ranking)
  // Run in parallel to keep the gate cheap on every share view.
  const [subRes, csListRes, itemCountRes] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("max_case_study_records, max_case_studies")
      .eq("user_id", ownerId)
      .single(),
    supabase
      .from("case_studies")
      .select("id, created_at")
      .eq("created_by_user_id", ownerId)
      .order("created_at", { ascending: false }),
    supabase
      .from("case_study_items")
      .select("*", { count: "exact", head: true })
      .eq("case_study_id", caseStudyId),
  ]);

  const subscription = subRes.data;
  if (!subscription) return ELIGIBLE;

  const maxRecords = Number(subscription.max_case_study_records ?? 0);
  const maxCaseStudies = Number(subscription.max_case_studies ?? 0);
  const itemCount = Number(itemCountRes.count ?? 0);

  // Records-over-limit check.
  if (maxRecords > 0 && itemCount > maxRecords) {
    return {
      eligible: false,
      reason: "records_over_limit",
      itemCount,
      maxRecords,
    };
  }

  // Case-study-extra check: rank this case study among the owner's; if
  // the user's tier caps at N, only the newest N stay shareable.
  const csList = (csListRes.data ?? []) as Array<{ id: string }>;
  const rank = csList.findIndex((row) => row.id === caseStudyId) + 1; // 1-based
  if (rank === 0) {
    // Case study not in the owner's list — shouldn't happen, fail open.
    return ELIGIBLE;
  }
  if (maxCaseStudies > 0 && rank > maxCaseStudies) {
    return {
      eligible: false,
      reason: "case_study_extra",
      caseStudyRank: rank,
      maxCaseStudies,
    };
  }

  return { eligible: true, itemCount, maxRecords, caseStudyRank: rank, maxCaseStudies };
}

/**
 * Atomic revocation used by the viewer-side lazy gate. Idempotent —
 * tightening the WHERE to `status='active'` means a parallel revoke
 * doesn't double-write or error.
 */
export async function revokeShareById(shareId: string): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase = (await createAdminClient()) as any;
  await supabase
    .from("shares")
    .update({ status: "revoked", updated_at: new Date().toISOString() })
    .eq("id", shareId)
    .eq("status", "active");
}
