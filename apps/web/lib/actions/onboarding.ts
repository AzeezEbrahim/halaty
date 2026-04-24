"use server";

import { createServerClient } from "@workspace/supabase/server";

/**
 * Mark the dashboard tour as completed for the current authenticated user.
 *
 * Stored on `public.users.onboarding_completed_at` so the tour does NOT
 * show again on a different device or browser. localStorage is still used
 * as an instant-UX cache so the dialog disappears immediately while the
 * round-trip to the DB happens in the background.
 *
 * Idempotent — multiple calls leave the timestamp at the first value
 * (no-op if already set).
 */
export async function markOnboardingCompleted(): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createServerClient();
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) {
      return { success: false, error: "Not authenticated" };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from("users")
      .update({ onboarding_completed_at: new Date().toISOString() })
      .eq("external_auth_id", authUser.id)
      .is("onboarding_completed_at", null); // first-write-wins; subsequent calls are no-ops

    if (error) {
      console.error("[markOnboardingCompleted] update failed:", error);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[markOnboardingCompleted]", message);
    return { success: false, error: message };
  }
}
