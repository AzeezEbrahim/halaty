import { getCurrentUser } from "@/lib/queries/user";
import { CheckoutSuccessClient } from "./page-client";

export default async function CheckoutSuccessPage() {
  // Don't redirect to /signup if session is lost — this page is reached
  // after returning from Polar's external checkout where the refresh token
  // can become stale. Just show the success UI regardless.
  const currentUser = await getCurrentUser().catch(() => null);

  const currentTier = currentUser?.subscription?.tier ?? null;

  return <CheckoutSuccessClient currentTier={currentTier} />;
}
