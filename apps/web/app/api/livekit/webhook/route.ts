import { NextResponse } from "next/server";
import { createAdminClient } from "@workspace/supabase/server";
import { getWebhookReceiver } from "@/lib/livekit/server";
import { createNotificationForUser } from "@/lib/actions/notifications";

export const dynamic = "force-dynamic";

/**
 * LiveKit webhook receiver. Configured by setting `webhook.urls` in
 * livekit.yaml (or via the LiveKit Cloud dashboard) to point here.
 *
 * Cares about exactly one event for now: `participant_joined`. When a doctor
 * joins a room, look up the share by room_name, find the case-study owner
 * (the patient), and create an in-app notification — the existing
 * notification-center realtime subscription rings the patient's bell within
 * a second.
 */
export async function POST(req: Request) {
  let body: string;
  try {
    body = await req.text();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const authHeader = req.headers.get("authorization") || "";

  let event;
  try {
    // verifies the JWT-style signature header against LIVEKIT_API_SECRET
    event = await getWebhookReceiver().receive(body, authHeader, true);
  } catch (err) {
    console.warn("[livekit-webhook] signature verification failed:", err);
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Only react to a doctor joining for now. Patient-join is silent (they
  // already know — they clicked the button).
  if (event.event !== "participant_joined") {
    return NextResponse.json({ ok: true, ignored: event.event });
  }

  const roomName = event.room?.name;
  const participant = event.participant;
  if (!roomName || !participant) {
    return NextResponse.json({ ok: true, ignored: "missing room/participant" });
  }

  // Identity prefix tells us role; cheaper than parsing JSON metadata for
  // the discriminator.
  if (!participant.identity?.startsWith("doctor-")) {
    return NextResponse.json({ ok: true, ignored: "not a doctor" });
  }

  const admin = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: share } = await (admin as any)
    .from("shares")
    .select(
      "id, case_study:case_studies!inner(title, profile:profiles!inner(user_id))",
    )
    .eq("room_name", roomName)
    .single();
  if (!share?.case_study?.profile?.user_id) {
    // Room exists in LiveKit but not mapped to one of our shares — could be
    // an AI voice room or stale data. Ignore.
    return NextResponse.json({ ok: true, ignored: "no matching share" });
  }

  let displayName = participant.name || "A doctor";
  try {
    const meta = JSON.parse(participant.metadata || "{}");
    if (meta.displayName) displayName = meta.displayName;
  } catch {
    /* metadata optional */
  }

  await createNotificationForUser(share.case_study.profile.user_id, {
    type: "share",
    priority: "high",
    title: "Doctor joined consultation",
    message: `${displayName} is in the consultation room for "${share.case_study.title}".`,
    referenceType: "share",
    referenceId: share.id,
  });

  return NextResponse.json({ ok: true });
}
