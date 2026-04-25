import { NextResponse } from "next/server";
import { createAdminClient, createServerClient } from "@workspace/supabase/server";
import {
  getShareByToken,
  ownsShare,
} from "@/lib/queries/consultation-room";
import { generateRoomName } from "@/lib/livekit/room-name";
import { deleteRoomIfExists } from "@/lib/livekit/server";

/**
 * Replace the consultation room slug with a fresh one. Kicks anyone in the
 * old room. Useful if the patient suspects the doctor leaked the link.
 * Leaves `room_enabled` as-is — caller controls that separately.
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

  const oldRoom = share.room_name;
  const newRoom = generateRoomName();

  const admin = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (admin as any)
    .from("shares")
    .update({ room_name: newRoom, room_settings: {} })
    .eq("id", share.id);
  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to regenerate room" },
      { status: 500 },
    );
  }

  if (oldRoom) {
    await deleteRoomIfExists(oldRoom);
  }

  return NextResponse.json({ roomName: newRoom });
}
