/**
 * Generate a URL-safe random slug for a LiveKit consultation room name.
 *
 * Format: `halaty-room-<10 chars>` — the "halaty-room-" prefix lets ops
 * filter our rooms in LiveKit logs vs the AI voice agent rooms (which are
 * `voice-<profileId>-<ts>`). The slug is unguessable; no derivation from
 * share_token / case_study_id, so a doctor with one share's URL can't
 * enumerate other rooms.
 */
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function generateRoomName(): string {
  // 10 chars × 62-symbol alphabet ≈ 5.96e17 possibilities — enough for
  // unguessability without making the URL ugly.
  const buf = new Uint8Array(10);
  crypto.getRandomValues(buf);
  let slug = "";
  for (let i = 0; i < buf.length; i++) {
    slug += ALPHABET[buf[i]! % ALPHABET.length];
  }
  return `halaty-room-${slug}`;
}
