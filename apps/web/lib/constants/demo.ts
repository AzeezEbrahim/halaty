/**
 * Demo mode: the site runs on sample data that is built into it, with no
 * database, and anyone can look around at /demo without an account.
 *
 * Turn it on with DEMO_MODE=true when you build the site. See docs/DEMO.md.
 */
export function isDemoMode(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "true";
}
