import type { Database } from "@workspace/supabase/types";

type SupabaseClient = Awaited<
  ReturnType<typeof import("@workspace/supabase/server").createServerClient>
>;

export async function updateStorageUsageForCurrentUser(
  supabase: SupabaseClient
): Promise<{ success: boolean; error?: string }> {
  // Resolve internal user id via DB helper
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userId, error: userError } = await (supabase.rpc as any)(
    "get_current_user_id"
  );

  if (userError || !userId) {
    return { success: false, error: userError?.message || "User not found" };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase.rpc as any)(
    "update_user_storage_usage",
    { user_uuid: userId }
  );

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  return { success: true };
}
