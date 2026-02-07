import { redirect } from "next/navigation";
import { createServerClient } from "@workspace/supabase/server";
import { SecurityPageClient } from "./page-client";
import { getSafeAuthUser } from "@/lib/queries/user";

export default async function SecurityPage() {
  // Get current user using safe auth helper
  const user = await getSafeAuthUser();

  if (!user) {
    redirect("/signup");
  }

  // Get phone + 2FA status from users table
  const supabase = await createServerClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userData } = await (supabase as any)
    .from('users')
    .select('phone, email_2fa_enabled')
    .eq('external_auth_id', user.id)
    .single();

  const phone = (userData as { phone: string | null } | null)?.phone ?? null;
  const email2faEnabled = (userData as { email_2fa_enabled: boolean } | null)?.email_2fa_enabled ?? false;

  // Serialize identities for the client (only the fields we need)
  const identities = (user.identities ?? []).map((identity) => ({
    id: identity.id,
    provider: identity.provider,
    identity_id: identity.identity_id,
    email: (identity.identity_data?.email as string) ?? null,
    created_at: identity.created_at ?? null,
  }));

  return (
    <SecurityPageClient
      email={user.email ?? ""}
      phone={phone}
      identities={identities}
      email2faEnabled={email2faEnabled}
    />
  );
}
