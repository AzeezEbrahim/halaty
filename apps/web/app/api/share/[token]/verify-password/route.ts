import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";
import bcrypt from "bcryptjs";
import { checkRateLimitAsync } from "@/lib/rate-limit";

/**
 * Public API route to verify share password.
 * No authentication required.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  // Rate limit: 10 attempts per 15 minutes per token (Redis-backed for multi-instance safety)
  const { allowed } = await checkRateLimitAsync(`share-pw:${token}`, { max: 10, windowSec: 900 });
  if (!allowed) {
    return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  }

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
      .select("id, password_hash, requires_password, status, expires_at")
      .eq("share_token", token)
      .single();

    if (shareError || !share) {
      // Try short code (case-insensitive)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: shareByCode, error: codeError } = await (supabase as any)
        .from("shares")
        .select("id, password_hash, requires_password, status, expires_at")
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

    // Check if password protection is enabled
    if (!share.requires_password || !share.password_hash) {
      return NextResponse.json({ valid: true });
    }

    // Verify password
    const isValid = await bcrypt.compare(password, share.password_hash);

    if (!isValid) {
      return NextResponse.json({ error: "Invalid password", valid: false }, { status: 401 });
    }

    return NextResponse.json({ valid: true });
  } catch (error) {
    console.error("Error verifying password:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
