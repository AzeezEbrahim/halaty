import { NextResponse } from "next/server";
import {
  getShareByToken,
  isShareLive,
} from "@/lib/queries/consultation-room";
import { listParticipants } from "@/lib/livekit/server";

/**
 * Lightweight snapshot for both patient and doctor sides:
 *   { enabled, live, participants: [{ identity, role, displayName, joinedAt }] }
 *
 * Public — no auth needed. Returns 404 for unknown tokens; doesn't reveal
 * whether a token would work if the share were active.
 */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token: shareToken } = await ctx.params;
  const share = await getShareByToken(shareToken);
  if (!share) {
    return NextResponse.json({ error: "Share not found" }, { status: 404 });
  }

  const live = isShareLive(share);
  const enabled = live && share.room_enabled;
  const rawParticipants = enabled && share.room_name
    ? await listParticipants(share.room_name)
    : [];

  // For password-protected shares, a bare token-holder (no password) must not
  // see participant identities/display names. Redact to presence only (role +
  // joinedAt) so the waiting-room indicator still works; authorized joiners get
  // full details in-room directly from LiveKit after the password gate.
  const participants = share.requires_password
    ? rawParticipants.map((p) => ({ role: p.role, joinedAt: p.joinedAt }))
    : rawParticipants;

  return NextResponse.json({
    enabled,
    live,
    participants,
  });
}
