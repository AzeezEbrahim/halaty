import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";
import { geocodeIp } from "@/lib/utils/geocode-ip";
import { checkRateLimitAsync } from "@/lib/rate-limit";

/**
 * Public API route to log share access.
 * No authentication required.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  // Rate limit to prevent audit-log flooding (30 / 5 min per token).
  const { allowed } = await checkRateLimitAsync(`share-log:${token}`, { max: 30, windowSec: 300 });
  if (!allowed) {
    return NextResponse.json({ success: true });
  }

  try {
    const supabase = await createAdminClient();

    // Get client IP from headers (CF-Connecting-IP for Cloudflare Tunnel/CDN)
    const cfIp = request.headers.get("cf-connecting-ip");
    const forwardedFor = request.headers.get("x-forwarded-for");
    const realIp = request.headers.get("x-real-ip");
    const ipAddress = cfIp || forwardedFor?.split(",")[0]?.trim() || realIp || null;

    // Get Cloudflare country header
    const cfCountry = request.headers.get("cf-ipcountry");

    // Get user agent
    const userAgent = request.headers.get("user-agent") || null;

    // Find share by token or short code
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, prefer-const
    let { data: share, error: shareError } = await (supabase as any)
      .from("shares")
      .select("id")
      .eq("share_token", token)
      .single();

    if (shareError || !share) {
      // Try short code (case-insensitive)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: shareByCode, error: codeError } = await (supabase as any)
        .from("shares")
        .select("id")
        .eq("short_code", token.toLowerCase())
        .single();

      if (codeError || !shareByCode) {
        return NextResponse.json({ error: "Share not found" }, { status: 404 });
      }
      share = shareByCode;
    }

    // Geocode IP for map visualization
    const geo = await geocodeIp({ ip: ipAddress, cfCountry });

    // Log access (security audit trail)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any).from("share_access_logs").insert({
      share_id: share.id,
      ip_address: ipAddress,
      user_agent: userAgent,
      ...(geo && {
        latitude: geo.latitude,
        longitude: geo.longitude,
        city: geo.city,
        country_code: geo.country_code,
      }),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error logging access:", error);
    // Don't fail the request if logging fails
    return NextResponse.json({ success: true });
  }
}
