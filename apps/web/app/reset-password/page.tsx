import { redirect } from "next/navigation";
import { ResetPasswordClient } from "./page-client";
import { getSafeAuthUser } from "@/lib/queries/user";

export default async function ResetPasswordPage() {
  // Verify user has a valid recovery session using safe auth helper
  const user = await getSafeAuthUser();

  // If no session, redirect to signup
  if (!user) {
    redirect("/signup?error=session_expired");
  }

  return <ResetPasswordClient />;
}
