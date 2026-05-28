import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";
import bcrypt from "bcryptjs";
import { enforceShareLookupRateLimit } from "@/lib/share/lookup-guard";
import {
  enforceSharePasswordRateLimit,
  shareAccessCookieName,
  mintShareAccessToken,
  shareAccessCookieMaxAge,
} from "@/lib/share/access";
import {
  checkCaseStudyShareEligibility,
  revokeShareById,
} from "@/lib/queries/share-eligibility";

/**
 * Public API route to verify share password.
 * No authentication required.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  // Per-IP lookup limit (enumeration defense). The password-attempt limit is
  // applied below, keyed on the canonical share id once it's resolved.
  const limited = await enforceShareLookupRateLimit(request);
  if (limited) return limited;

  try {
    const body = await request.json();
    const { password } = body;

    if (!password) {
      return NextResponse.json({ error: "Password is required" }, { status: 400 });
    }

    const supabase = await createAdminClient();

    // Find share by token or short code
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, prefer-const
    let { data: share, error: shareError } = await (supabase as any)
      .from("shares")
      .select("id, password_hash, requires_password, status, expires_at, case_study_id")
      .eq("share_token", token)
      .single();

    if (shareError || !share) {
      // Try short code (case-insensitive)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: shareByCode, error: codeError } = await (supabase as any)
        .from("shares")
        .select("id, password_hash, requires_password, status, expires_at, case_study_id")
        .eq("short_code", token.toLowerCase())
        .single();

      if (codeError || !shareByCode) {
        return NextResponse.json({ error: "Share not found" }, { status: 404 });
      }
      share = shareByCode;
    }

    // Check share status
    if (share.status === "revoked") {
      return NextResponse.json(
        { error: "This share has been revoked", status: "revoked" },
        { status: 410 }
      );
    }

    if (share.expires_at && new Date(share.expires_at) < new Date()) {
      return NextResponse.json(
        { error: "This share has expired", status: "expired" },
        { status: 410 }
      );
    }

    // Over-limit case-study gate. Block before the password compare so the
    // doctor isn't tricked into entering a password for a share that's
    // about to 410.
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

    // Check if password protection is enabled
    if (!share.requires_password || !share.password_hash) {
      return NextResponse.json({ valid: true });
    }

    // Rate-limit password attempts: per canonical share id + per IP (Redis).
    if (!(await enforceSharePasswordRateLimit(share.id, request))) {
      return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
    }

    // Verify password
    const isValid = await bcrypt.compare(password, share.password_hash);
    if (!isValid) {
      return NextResponse.json({ error: "Invalid password", valid: false }, { status: 401 });
    }

    // Mint a short-lived HttpOnly proof cookie so subsequent share requests
    // (data, downloads, DICOM tiles, the consultation room opened in a new tab)
    // are authorized WITHOUT the password ever appearing in a URL/query string.
    const res = NextResponse.json({ valid: true });
    res.cookies.set(shareAccessCookieName(share.id), mintShareAccessToken(share.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/share",
      maxAge: shareAccessCookieMaxAge(),
    });
    return res;
  } catch (error) {
    console.error("Error verifying password:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
