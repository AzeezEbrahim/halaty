import { AccessToken, RoomServiceClient, WebhookReceiver } from "livekit-server-sdk";

const LIVEKIT_URL = process.env.LIVEKIT_URL;
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY;
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET;

/**
 * Token TTL for consultation rooms. 1h is long enough for a typical visit and
 * short enough that disabling the room actually kicks people on next refresh.
 * Override via env for testing.
 */
const TOKEN_TTL_SECONDS = parseInt(
  process.env.LIVEKIT_CONSULTATION_TOKEN_TTL_SECONDS || "3600",
  10,
);

function assertEnv(): {
  url: string;
  apiKey: string;
  apiSecret: string;
} {
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    throw new Error("LiveKit env (LIVEKIT_URL/API_KEY/API_SECRET) is not configured");
  }
  return { url: LIVEKIT_URL, apiKey: LIVEKIT_API_KEY, apiSecret: LIVEKIT_API_SECRET };
}

/**
 * Server-side RoomService client. Used to delete rooms (kick everyone),
 * list participants, and apply admin actions. Lazy-init so dev servers
 * without LiveKit env don't crash on import.
 */
export function getRoomService(): RoomServiceClient {
  const { url, apiKey, apiSecret } = assertEnv();
  // RoomServiceClient needs the HTTPS host, not the wss:// signaling URL.
  const httpUrl = url.replace(/^ws/, "http");
  return new RoomServiceClient(httpUrl, apiKey, apiSecret);
}

export interface PatientTokenInput {
  roomName: string;
  /** internal user id (UUID) */
  userId: string;
  displayName: string;
}

export interface DoctorTokenInput {
  roomName: string;
  displayName: string;
}

/**
 * Patient = host. Can publish/subscribe AND has roomAdmin so they can call
 * removeParticipant / mute remote tracks. canUpdateOwnMetadata so client UI
 * can flag itself "host".
 */
export async function issuePatientToken(input: PatientTokenInput): Promise<string> {
  const { apiKey, apiSecret } = assertEnv();
  const at = new AccessToken(apiKey, apiSecret, {
    identity: `patient-${input.userId}`,
    name: input.displayName,
    ttl: TOKEN_TTL_SECONDS,
    metadata: JSON.stringify({ role: "patient" }),
  });
  at.addGrant({
    room: input.roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    roomAdmin: true,
    canUpdateOwnMetadata: true,
  });
  return at.toJwt();
}

/**
 * Doctor = guest. Same media perms but no roomAdmin (can't kick/mute the
 * patient). Identity is randomized so the patient sees the typed display
 * name without leaking any account id.
 */
export async function issueDoctorToken(input: DoctorTokenInput): Promise<string> {
  const { apiKey, apiSecret } = assertEnv();
  const guestId = crypto.randomUUID().slice(0, 8);
  const at = new AccessToken(apiKey, apiSecret, {
    identity: `doctor-${guestId}`,
    name: input.displayName,
    ttl: TOKEN_TTL_SECONDS,
    metadata: JSON.stringify({ role: "doctor", displayName: input.displayName }),
  });
  at.addGrant({
    room: input.roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    canUpdateOwnMetadata: true,
  });
  return at.toJwt();
}

/**
 * Best-effort room teardown. Used on disable / regenerate / share revoke.
 * Swallows "room does not exist" — that's the desired post-state anyway.
 */
export async function deleteRoomIfExists(roomName: string): Promise<void> {
  if (!roomName) return;
  try {
    await getRoomService().deleteRoom(roomName);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // LiveKit returns "room does not exist" if it's already empty/gone — fine.
    if (!/does not exist|not found/i.test(msg)) {
      console.warn(`[livekit] deleteRoom(${roomName}) failed: ${msg}`);
    }
  }
}

export interface RoomParticipant {
  identity: string;
  /** From token metadata: "patient" or "doctor". */
  role: "patient" | "doctor" | "unknown";
  displayName: string;
  joinedAt: number;
}

/**
 * Snapshot the current participants in a room for the patient's status UI.
 * Empty list if the room doesn't exist (no one has joined yet).
 */
export async function listParticipants(roomName: string): Promise<RoomParticipant[]> {
  if (!roomName) return [];
  try {
    const ps = await getRoomService().listParticipants(roomName);
    return ps.map((p) => {
      let role: RoomParticipant["role"] = "unknown";
      let displayName = p.name || p.identity;
      try {
        const meta = JSON.parse(p.metadata || "{}");
        if (meta.role === "patient" || meta.role === "doctor") role = meta.role;
        if (meta.displayName) displayName = meta.displayName;
      } catch {
        /* metadata is optional/free-form */
      }
      return {
        identity: p.identity,
        role,
        displayName,
        joinedAt: Number(p.joinedAt) * 1000,
      };
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/does not exist|not found/i.test(msg)) {
      console.warn(`[livekit] listParticipants(${roomName}) failed: ${msg}`);
    }
    return [];
  }
}

/**
 * Webhook receiver — verifies the signature header before we trust the body.
 * Reuses LIVEKIT_API_KEY/SECRET (LiveKit's webhook signing uses the same
 * pair unless you explicitly set a separate webhook key in livekit.yaml).
 */
export function getWebhookReceiver(): WebhookReceiver {
  const { apiKey, apiSecret } = assertEnv();
  return new WebhookReceiver(apiKey, apiSecret);
}
