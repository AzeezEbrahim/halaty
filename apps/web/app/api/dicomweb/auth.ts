/**
 * Shared authentication + profile resolution for DICOMweb API routes.
 *
 * Every DICOMweb route calls `authenticateDicomweb()` and receives the
 * Supabase client plus the active profile ID — or an HTTP error Response.
 */

import { NextResponse } from "next/server";
import { createServerClient } from "@workspace/supabase/server";

type ServerSupabaseClient = Awaited<ReturnType<typeof createServerClient>>;

interface AuthResult {
  supabase: ServerSupabaseClient;
  profileId: string;
}

export async function authenticateDicomweb(): Promise<AuthResult | NextResponse> {
  const supabase = await createServerClient();

  // 1. Auth check
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // 2. Resolve active profile
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userData, error: userError } = await (supabase as any)
    .from("users")
    .select("active_profile_id")
    .eq("external_auth_id", authUser.id)
    .single();

  if (userError || !userData?.active_profile_id) {
    return NextResponse.json({ error: "No active profile" }, { status: 403 });
  }

  return { supabase, profileId: userData.active_profile_id as string };
}
