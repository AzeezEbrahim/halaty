import { NextResponse } from "next/server";
import { createAdminClient, createServerClient } from "@workspace/supabase/server";
import {
  getShareByToken,
  ownsShare,
} from "@/lib/queries/consultation-room";
import { deleteRoomIfExists } from "@/lib/livekit/server";

/**
 * Patient flips the room OFF. Drops anyone currently in the room (LiveKit
 * deleteRoom). Keeps `room_name` so re-enable later reuses the same slug
 * (URL stays stable for the doctor). Use /regenerate to invalidate.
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

  const admin = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (admin as any)
    .from("shares")
    .update({ room_enabled: false })
    .eq("id", share.id);
  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to disable room" },
      { status: 500 },
    );
  }

  // Best-effort kick. If LiveKit is down or the room doesn't exist anymore
  // the helper swallows the error — DB state is still correct.
  if (share.room_name) {
    await deleteRoomIfExists(share.room_name);
  }

  return NextResponse.json({ enabled: false });
}
