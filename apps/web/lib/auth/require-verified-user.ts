import "server-only";
import { createServerClient } from "@workspace/supabase/server";

/**
 * Thrown when the caller is not authenticated at all.
 */
export class UnauthenticatedError extends Error {
  constructor() {
    super("Not authenticated");
    this.name = "UnauthenticatedError";
  }
}

/**
 * Thrown when the caller has a valid session but has NOT completed the email
 * 2FA challenge (users.two_factor_pending is true). Surfacing this as a thrown
 * error is intentional: the only way to reach an action while pending is the
 * attack path (a direct POST to an action on a middleware-allowed route like
 * /2fa) — legitimate users clear 2FA before any action runs.
 */
export class TwoFactorPendingError extends Error {
  constructor() {
    super("2FA verification required");
    this.name = "TwoFactorPendingError";
  }
}

/**
 * The DAL (data-access-layer) gate for SERVER ACTIONS.
 *
 * Next.js middleware and page/layout auth checks do NOT protect Server Actions:
 * an action is reachable via a direct POST (by its Next-Action id) on ANY path
 * that middleware lets through — including /2fa, which middleware must allow so
 * a pending user can verify. Therefore every action that reads or writes PHI
 * (or otherwise sensitive account state) MUST call this itself.
 *
 * Verifies (1) a real, server-validated session and (2) that email-2FA is
 * satisfied — i.e. the user is NOT mid-challenge. Returns the auth user id.
 *
 * Do NOT call this in the auth/2FA flows themselves (signIn, verifyOtp,
 * verify2FASignIn, etc.) or in public actions (contact, waitlist) — those run
 * before/around the 2FA gate.
 */
export async function requireVerifiedUser(): Promise<{ authId: string }> {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new UnauthenticatedError();

  const { data } = await supabase
    .from("users")
    .select("email_2fa_enabled, two_factor_pending")
    .eq("external_auth_id", user.id)
    .single();

  const flags = data as
    | { email_2fa_enabled: boolean | null; two_factor_pending: boolean | null }
    | null;

  if (flags?.email_2fa_enabled && flags?.two_factor_pending) {
    throw new TwoFactorPendingError();
  }

  return { authId: user.id };
}
