import { redirect } from "next/navigation";
import { createServerClient } from "@workspace/supabase/server";
import { ResetPasswordClient } from "./page-client";

export default async function ResetPasswordPage() {
  // Verify user has a valid recovery session
  const supabase = await createServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  // If no session or error, redirect to signup
  if (error || !user) {
    redirect("/signup?error=session_expired");
  }

  return <ResetPasswordClient />;
}
