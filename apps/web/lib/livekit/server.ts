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

/**
 * Hard ceiling on every LiveKit control-plane request (listParticipants,
 * deleteRoom, …). Without it the SDK fetch can hang on a network blip until
 * the OS socket timeout (60–120s) — that's what made /room/status stall for
 * over a minute. Seconds; override via env.
 */
const REQUEST_TIMEOUT_SECONDS = parseInt(
  process.env.LIVEKIT_REQUEST_TIMEOUT_SECONDS || "3",
  10,
);

/**
 * /room/status is polled every few seconds by every open patient + doctor
 * tab. Cache the participant snapshot per room so the common case is served
 * from memory and we hit LiveKit at most once per window regardless of how
 * many tabs poll. Milliseconds; override via env.
 */
const PARTICIPANTS_CACHE_TTL_MS = parseInt(
  process.env.LIVEKIT_PARTICIPANTS_CACHE_TTL_MS || "3000",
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

let roomServiceSingleton: RoomServiceClient | null = null;

/**
 * Server-side RoomService client. Used to delete rooms (kick everyone),
 * list participants, and apply admin actions. Lazy-init (so dev servers
 * without LiveKit env don't crash on import) and memoized — one client reuses
 * an HTTP keep-alive pool instead of opening a fresh TLS connection per call.
 * A request timeout is applied so a stuck LiveKit request fails fast.
 */
export function getRoomService(): RoomServiceClient {
  if (roomServiceSingleton) return roomServiceSingleton;
  const { url, apiKey, apiSecret } = assertEnv();
  // RoomServiceClient needs the HTTPS host, not the wss:// signaling URL.
  const httpUrl = url.replace(/^ws/, "http");
  roomServiceSingleton = new RoomServiceClient(httpUrl, apiKey, apiSecret, {
    requestTimeout: REQUEST_TIMEOUT_SECONDS,
  });
  return roomServiceSingleton;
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

interface ParticipantsCacheEntry {
  at: number;
  data: RoomParticipant[];
}

// Per-room snapshot cache. Process-local — perfect for the single long-lived
// Next.js server; absorbs the 5s polling from every open tab.
const participantsCache = new Map<string, ParticipantsCacheEntry>();

/**
 * Snapshot the current participants in a room for the patient's status UI.
 * Empty list if the room doesn't exist (no one has joined yet).
 *
 * Cached for PARTICIPANTS_CACHE_TTL_MS so high-frequency polling doesn't hit
 * LiveKit on every request. On failure (incl. request timeout) we return an
 * empty snapshot and briefly negative-cache it so an outage can't make every
 * poll wait out the timeout; presence self-heals on the next success.
 */
export async function listParticipants(roomName: string): Promise<RoomParticipant[]> {
  if (!roomName) return [];

  const cached = participantsCache.get(roomName);
  if (cached && Date.now() - cached.at < PARTICIPANTS_CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const ps = await getRoomService().listParticipants(roomName);
    const mapped = ps.map((p) => {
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
    // Drop snapshots for rooms no longer being polled (e.g. after a
    // regenerate) so the map can't grow across the process lifetime.
    const cutoff = Date.now() - PARTICIPANTS_CACHE_TTL_MS;
    for (const [k, v] of participantsCache) {
      if (v.at < cutoff) participantsCache.delete(k);
    }
    participantsCache.set(roomName, { at: Date.now(), data: mapped });
    return mapped;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/does not exist|not found/i.test(msg)) {
      console.warn(`[livekit] listParticipants(${roomName}) failed: ${msg}`);
    }
    participantsCache.set(roomName, { at: Date.now(), data: [] });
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
