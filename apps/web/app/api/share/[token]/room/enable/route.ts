import { NextResponse } from "next/server";
import { createAdminClient, createServerClient } from "@workspace/supabase/server";
import {
  getShareByToken,
  isShareLive,
  ownsShare,
  patientCanUseConsultation,
} from "@/lib/queries/consultation-room";
import { generateRoomName } from "@/lib/livekit/room-name";

/**
 * Patient flips the consultation room ON for this share. Idempotent — calling
 * this on an already-enabled room is a no-op except it returns the current
 * room_name. Generates and stores `room_name` on first enable, then reuses
 * it across enable/disable cycles.
 */
export async function POST(
  _req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token: shareToken } = await ctx.params;

  const supabase = await createServerClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const share = await getShareByToken(shareToken);
  if (!share) {
    return NextResponse.json({ error: "Share not found" }, { status: 404 });
  }
  if (!(await ownsShare(share, authUser.id))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isShareLive(share)) {
    return NextResponse.json(
      { error: "This share is not active" },
      { status: 409 },
    );
  }

  const tier = await patientCanUseConsultation(authUser.id);
  if (!tier.allowed) {
    return NextResponse.json(
      { error: tier.reason, code: "UPGRADE_REQUIRED" },
      { status: 403 },
    );
  }

  const admin = await createAdminClient();
  const newRoomName = share.room_name ?? generateRoomName();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (admin as any)
    .from("shares")
    .update({ room_enabled: true, room_name: newRoomName })
    .eq("id", share.id);
  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to enable room" },
      { status: 500 },
    );
  }

  return NextResponse.json({ enabled: true, roomName: newRoomName });
}
