/**
 * Demo mode: the whole site runs on a separate database that holds only made-up
 * data, and anyone can look around at /demo without an account.
 *
 * Changes are refused by the database itself (supabase/demo/read-only.sql), not
 * by this flag. Never turn it on for a site with real users: see docs/DEMO.md.
 */
export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}
