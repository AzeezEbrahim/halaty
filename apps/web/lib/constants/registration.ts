// Registration gate.
//
// New account creation (email + Google) is paused while
// REGISTRATION_OPEN === "false". Anything else (including unset) is treated as
// OPEN — fail-open by design. Flip the env var to "false" to pause sign-ups.
//
// Deliberately NOT a NEXT_PUBLIC_ var: those are inlined at build time, so
// flipping them in prod would require a rebuild. This is server-only and read
// at runtime (in the signup page, the signUp action, and the OAuth callback),
// so prod toggles via an env change + restart — no rebuild. The client never
// reads it directly; the server passes the result down as a prop.
export function isRegistrationOpen(): boolean {
  return process.env.REGISTRATION_OPEN !== "false";
}
