import { redirect } from "next/navigation";
import { createServerClient } from "@workspace/supabase/server";
import { SecurityPageClient } from "./page-client";

export default async function SecurityPage() {
  const supabase = await createServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/signup");
  }

  // Get phone from users table (more reliable than auth.users in local dev)
  const { data: userData } = await supabase
    .from('users')
    .select('phone')
    .eq('external_auth_id', user.id)
    .single();

  const phone = (userData as { phone: string | null } | null)?.phone ?? null;

  return (
    <SecurityPageClient
      email={user.email ?? ""}
      phone={phone}
    />
  );
}
