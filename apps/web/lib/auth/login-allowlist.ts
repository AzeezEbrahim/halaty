import "server-only";
import { createAdminClient } from "@workspace/supabase/server";

/**
 * Whether `email` is on the login allow-list.
 *
 * Only meaningful while registration is paused (REGISTRATION_OPEN=false) — the
 * callers gate on isRegistrationOpen() first, so this is just the membership
 * check. Fails closed (returns false) on lookup error, since it only runs
 * during a pause where blocking is the safe default.
 */
export async function isLoginAllowed(email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  const supabase = await createAdminClient();
  const { data, error } = await supabase
    .from("login_allowlist")
    .select("email")
    .eq("email", normalized)
    .maybeSingle();

  if (error) {
    console.error("[login-allowlist] lookup failed:", error.message);
    return false;
  }
  return Boolean(data);
}
