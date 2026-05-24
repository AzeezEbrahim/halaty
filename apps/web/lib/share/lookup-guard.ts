import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { checkRateLimitAsync } from "@/lib/rate-limit";

/**
 * Best-effort client IP from CDN/proxy headers. In production the app sits
 * behind Cloudflare, so `cf-connecting-ip` is authoritative; the others are
 * fallbacks for other proxy setups / local dev.
 */
export function getClientIp(request: NextRequest): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

// Per-IP budget for PUBLIC share *lookup* endpoints (the ones that resolve a
// token/short_code and return the PHI payload or a file). A legit viewer opens
// these a handful of times; this budget is generous for humans but prohibitive
// for short_code enumeration. NOTE: deliberately NOT applied to the DICOMweb
// sub-resource routes — an imaging study legitimately fires hundreds of
// instance/frame requests, and those are already protected from enumeration by
// the high-entropy token (see generateShortCode).
const SHARE_LOOKUP_MAX_PER_MIN = 60;

/**
 * Per-IP rate limit applied BEFORE a share token / short_code is resolved.
 * The short_code is a low-entropy, unauthenticated capability to PHI, so an
 * unthrottled lookup is a mass-enumeration primitive. Returns a 429 response to
 * short-circuit the handler, or null to proceed.
 */
export async function enforceShareLookupRateLimit(
  request: NextRequest
): Promise<NextResponse | null> {
  const ip = getClientIp(request);
  const { allowed, retryAfterSec } = await checkRateLimitAsync(`share-ip:${ip}`, {
    max: SHARE_LOOKUP_MAX_PER_MIN,
    windowSec: 60,
  });
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please slow down." },
      { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
    );
  }
  return null;
}
