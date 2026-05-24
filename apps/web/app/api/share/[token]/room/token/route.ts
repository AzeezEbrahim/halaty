import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createAdminClient, createServerClient } from "@workspace/supabase/server";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import {
  getShareByToken,
  isShareLive,
  ownsShare,
  patientCanUseConsultation,
} from "@/lib/queries/consultation-room";
import { issueDoctorToken, issuePatientToken } from "@/lib/livekit/server";
import { generateRoomName } from "@/lib/livekit/room-name";
import {
  checkCaseStudyShareEligibility,
  revokeShareById,
} from "@/lib/queries/share-eligibility";

/**
 * Lazily generate + persist a room_name slug if the share is enabled but
 * doesn't have one yet. This happens for shares created before the
 * default-on migration, or shares that toggled enable→disable→enable
 * without the original /enable round-trip having ever fired (since enable
 * is now implicit by default). Returns the slug whether it was just
 * created or already existed.
 */
async function ensureRoomName(shareId: string, currentName: string | null): Promise<string> {
  if (currentName) return currentName;
  const newName = generateRoomName();
  const admin = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (admin as any)
    .from("shares")
    .update({ room_name: newName })
    .eq("id", shareId)
    .is("room_name", null); // first-write-wins; tolerate race with /enable
  if (error) {
    console.error("[room/token] failed to lazily set room_name:", error.message);
  }
  return newName;
}

const LIVEKIT_URL = process.env.LIVEKIT_URL;

/**
 * Issue a LiveKit access token for the consultation room attached to this
 * share. Branches on caller:
 *   - Authenticated AND owns this share → patient JWT (admin perms).
 *   - Anonymous → doctor JWT (no admin), but only if room_enabled and the
 *     share's password gate (if any) passes.
 *
 * Body shape: { displayName?: string, password?: string }
 *
 *   - displayName: required for doctor; defaulted to user's profile name for patient.
 *   - password: required for password-protected shares (any caller).
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token: shareToken } = await ctx.params;
  if (!LIVEKIT_URL) {
    return NextResponse.json(
      { error: "Live consultation is not configured" },
      { status: 503 },
    );
  }

  const share = await getShareByToken(shareToken);
  if (!share) {
    return NextResponse.json({ error: "Share not found" }, { status: 404 });
  }
  if (!isShareLive(share)) {
    return NextResponse.json(
      { error: "This share is no longer active", code: "SHARE_INACTIVE" },
      { status: 410 },
    );
  }

  // Over-limit case-study gate. Stop a doctor from entering a video room
  // attached to a case study that the patient's current tier no longer
  // permits to share. Mirrors the gate in /api/share/[token]/route.ts.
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

  const body = (await req.json().catch(() => ({}))) as {
    displayName?: string;
    password?: string;
  };

  // Password gate (same rule as the share-page itself). Apply to BOTH roles
  // — if the share is password-protected, knowing only the URL shouldn't be
  // enough to drop into a video call.
  if (share.requires_password) {
    // Rate-limit password attempts (10 / 15 min per share) so the share
    // password can't be brute-forced via the room-token endpoint.
    const { allowed } = await checkRateLimitAsync(`share-pw:${share.id}`, { max: 10, windowSec: 900 });
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Try again later." },
        { status: 429 },
      );
    }

    const headerPwd = req.headers.get("X-Share-Password") || "";
    const bodyPwd = body.password || "";
    const provided = headerPwd || bodyPwd;
    if (!provided) {
      return NextResponse.json(
        { error: "Password required", code: "PASSWORD_REQUIRED" },
        { status: 401 },
      );
    }
    const admin = await createAdminClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: row } = await (admin as any)
      .from("shares")
      .select("password_hash")
      .eq("id", share.id)
      .single();
    if (!row?.password_hash || !(await bcrypt.compare(provided, row.password_hash))) {
      return NextResponse.json(
        { error: "Invalid password", code: "PASSWORD_INVALID" },
        { status: 401 },
      );
    }
  }

  // Decide patient vs doctor by checking auth.
  const supabase = await createServerClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  // Patient path: authenticated + owns this share.
  if (authUser && (await ownsShare(share, authUser.id))) {
    const tier = await patientCanUseConsultation(authUser.id);
    if (!tier.allowed) {
      return NextResponse.json(
        { error: "Consultation rooms require a paid plan", code: "UPGRADE_REQUIRED" },
        { status: 403 },
      );
    }
    // Patient can join even if room_enabled=false (they're the host — opening
    // the room from inside is essentially the same as flipping the toggle).
    const roomName = await ensureRoomName(share.id, share.room_name);

    const admin = await createAdminClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: userRow } = await (admin as any)
      .from("users")
      .select("id, active_profile_id")
      .eq("external_auth_id", authUser.id)
      .single();
    const internalUserId = userRow?.id || authUser.id;

    let displayName = body.displayName?.trim() || "";
    if (!displayName && userRow?.active_profile_id) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: profile } = await (admin as any)
        .from("profiles")
        .select("first_name, last_name")
        .eq("id", userRow.active_profile_id)
        .single();
      displayName =
        [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
        "Patient";
    }

    const token = await issuePatientToken({
      roomName,
      userId: String(internalUserId),
      displayName: displayName || "Patient",
    });
    return NextResponse.json({
      role: "patient",
      token,
      serverUrl: LIVEKIT_URL,
      roomName,
    });
  }

  // Doctor (guest) path.
  if (!share.room_enabled) {
    return NextResponse.json(
      {
        error: "The consultation room is currently disabled",
        code: "ROOM_DISABLED",
      },
      { status: 423 },
    );
  }
  // Lazy room name: same backfill as the patient branch above. Doctor
  // can show up first; create the slug on demand.
  const doctorRoomName = await ensureRoomName(share.id, share.room_name);
  const displayName = body.displayName?.trim();
  if (!displayName) {
    return NextResponse.json(
      { error: "displayName is required", code: "DISPLAY_NAME_REQUIRED" },
      { status: 400 },
    );
  }
  if (displayName.length > 80) {
    return NextResponse.json(
      { error: "displayName is too long", code: "DISPLAY_NAME_TOO_LONG" },
      { status: 400 },
    );
  }

  const token = await issueDoctorToken({
    roomName: doctorRoomName,
    displayName,
  });
  return NextResponse.json({
    role: "doctor",
    token,
    serverUrl: LIVEKIT_URL,
    roomName: doctorRoomName,
  });
}
