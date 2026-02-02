import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getStorageUsage, getAiCredits } from "@/lib/queries/usage";
import { UsagePageClient } from "./page-client";

export default async function UsagePage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { user, subscription } = currentUser;

  // Fetch usage data in parallel
  const [storageUsage, aiCredits] = await Promise.all([
    getStorageUsage(user.id),
    getAiCredits(user.id),
  ]);

  return (
    <UsagePageClient
      subscription={subscription}
      storageUsage={storageUsage}
      aiCredits={aiCredits}
    />
  );
}
