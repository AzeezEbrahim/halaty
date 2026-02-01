import { redirect } from "next/navigation";
import { createServerClient } from "@workspace/supabase/server";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export default async function ResetPasswordPage() {
  // Verify user has a valid recovery session
  const supabase = await createServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  // If no session or error, redirect to forgot-password
  if (error || !user) {
    redirect("/forgot-password?error=session_expired");
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <ResetPasswordForm />
    </div>
  );
}
