import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";

/**
 * Public API route to log share access.
 * No authentication required.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  try {
    const supabase = await createAdminClient();

    // Get client IP from headers
    const forwardedFor = request.headers.get("x-forwarded-for");
    const realIp = request.headers.get("x-real-ip");
    const ipAddress = forwardedFor?.split(",")[0]?.trim() || realIp || null;

    // Get user agent
    const userAgent = request.headers.get("user-agent") || null;

    // Find share by token or short code
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, prefer-const
    let { data: share, error: shareError } = await (supabase as any)
      .from("shares")
      .select("id, view_count")
      .eq("share_token", token)
      .single();

    if (shareError || !share) {
      // Try short code (case-insensitive)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: shareByCode, error: codeError } = await (supabase as any)
        .from("shares")
        .select("id, view_count")
        .ilike("short_code", token)
        .single();

      if (codeError || !shareByCode) {
        return NextResponse.json({ error: "Share not found" }, { status: 404 });
      }
      share = shareByCode;
    }

    // Log access
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any).from("share_access_logs").insert({
      share_id: share.id,
      ip_address: ipAddress,
      user_agent: userAgent,
    });

    // Increment view count
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from("shares")
      .update({ view_count: (share.view_count || 0) + 1 })
      .eq("id", share.id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error logging access:", error);
    // Don't fail the request if logging fails
    return NextResponse.json({ success: true });
  }
}
