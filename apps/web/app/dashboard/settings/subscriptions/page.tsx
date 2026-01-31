import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getUserSubscription } from "@/lib/queries/subscription";
import { getStorageUsage, getAiCredits } from "@/lib/queries/usage";
import { SubscriptionPageClient } from "./page-client";

export default async function SubscriptionsPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/login");
  }

  const { user, subscription } = currentUser;

  // Fetch usage data in parallel
  const [storageUsage, aiCredits] = await Promise.all([
    getStorageUsage(user.id),
    getAiCredits(user.id),
  ]);

  return (
    <SubscriptionPageClient
      subscription={subscription}
      storageUsage={storageUsage}
      aiCredits={aiCredits}
    />
  );
}
