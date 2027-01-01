import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { getCurrentUser } from "@/lib/queries/user";
import { isDemoMode } from "@/lib/constants/demo";
import { isRegistrationOpen } from "@/lib/constants/registration";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; login?: string }>;
}) {
  const currentUser = await getCurrentUser();
  const params = await searchParams;

  if (currentUser) {
    redirect("/dashboard");
  }

  // Private, unlinked override: /signup?login=1 reveals the normal login flow
  // for existing users while public registration is paused. registrationOpen is
  // read server-side at runtime so prod toggles without a rebuild.
  return (
    <AuthForm
      initialError={params.error}
      loginOverride={params.login === "1"}
      registrationOpen={isRegistrationOpen()}
      demoMode={isDemoMode()}
    />
  );
}
