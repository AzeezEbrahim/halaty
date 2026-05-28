import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/share/lookup-guard";

/**
 * Share-access proof cookie + unified password gate for public share endpoints.
 *
 * Why a cookie: password-protected share data (DICOM tiles via OHIF, the
 * consultation room opened in a new tab, ZIP/PDF downloads) is fetched by plain
 * browser GETs that CANNOT attach a custom header — which is why the password
 * historically leaked into URLs / query strings (browser history, Referer,
 * CDN/server logs). After `verify-password` confirms the bcrypt hash once, we
 * set a short-lived signed HttpOnly cookie scoped to the share; every
 * subsequent request carries it automatically (no password in the URL, and no
 * bcrypt per request).
 *
 * Secret: reuses the same server secret as the other signed cookies. Falls back
 * to SUPABASE_JWT_SECRET so no new env var is strictly required.
 */
const SHARE_ACCESS_TTL_SEC = 6 * 60 * 60; // 6 hours

function secret(): string {
  return (
    process.env.SHARE_ACCESS_SECRET ||
    process.env.TWO_FA_COOKIE_SECRET ||
    process.env.SUPABASE_JWT_SECRET ||
    ""
  );
}

export function shareAccessCookieName(shareId: string): string {
  return `share-access-${shareId}`;
}

/** Mint a signed `exp.hmac` proof token bound to a specific share id. */
export function mintShareAccessToken(shareId: string): string {
  const exp = Math.floor(Date.now() / 1000) + SHARE_ACCESS_TTL_SEC;
  const sig = createHmac("sha256", secret()).update(`${shareId}:${exp}`).digest("hex");
  return `${exp}.${sig}`;
}

export function shareAccessCookieMaxAge(): number {
  return SHARE_ACCESS_TTL_SEC;
}

function verifyShareAccessToken(shareId: string, value: string | undefined): boolean {
  if (!value) return false;
  const dot = value.indexOf(".");
  if (dot === -1) return false;
  const exp = parseInt(value.slice(0, dot), 10);
  const sig = value.slice(dot + 1);
  if (!exp || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = createHmac("sha256", secret()).update(`${shareId}:${exp}`).digest("hex");
  if (sig.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

/** Read a named cookie from a raw Request (works for NextRequest too). */
function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return undefined;
}

/**
 * Unified per-IP + per-share password attempt limit (Redis-atomic). Keyed on
 * the CANONICAL share id (not the URL token) so short_code vs share_token vs
 * casing can't be used to multiply attempts.
 */
export async function enforceSharePasswordRateLimit(
  shareId: string,
  request: Request
): Promise<boolean> {
  const ip = getClientIp(request);
  const [byShare, byIp] = await Promise.all([
    checkRateLimitAsync(`share-pw:${shareId}`, { max: 10, windowSec: 900 }),
    checkRateLimitAsync(`share-pw-ip:${ip}`, { max: 30, windowSec: 900 }),
  ]);
  return byShare.allowed && byIp.allowed;
}

type ShareForAccess = {
  id: string;
  requires_password?: boolean | null;
  password_hash?: string | null;
};

/**
 * The single gate every password-protected share endpoint uses.
 *
 * - No password required → allowed.
 * - Valid proof cookie → allowed (no bcrypt, no rate-limit cost — fast path for
 *   OHIF tiles and repeat requests).
 * - Otherwise consume a rate-limited attempt and bcrypt-compare the
 *   `X-Share-Password` header. Query-string passwords are NOT accepted.
 */
export async function checkShareAccess(
  share: ShareForAccess,
  request: Request
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!share.requires_password || !share.password_hash) return { ok: true };

  // Fast path: a valid proof cookie from a prior verify-password.
  if (verifyShareAccessToken(share.id, readCookie(request, shareAccessCookieName(share.id)))) {
    return { ok: true };
  }

  // Slow path: a header password is a real attempt — rate-limit it.
  if (!(await enforceSharePasswordRateLimit(share.id, request))) {
    return { ok: false, status: 429, error: "Too many attempts. Try again later." };
  }
  const headerPw = request.headers.get("X-Share-Password");
  if (!headerPw || !(await bcrypt.compare(headerPw, share.password_hash))) {
    return { ok: false, status: 401, error: "Password required" };
  }
  return { ok: true };
}
