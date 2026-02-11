import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getStorageUsage, getAiCredits, getDetailedUsage } from "@/lib/queries/usage";
import { getUserUsageSummary } from "@/lib/queries/limits";
import { UsagePageClient } from "./page-client";

export default async function UsagePage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { user, subscription } = currentUser;

  // Fetch usage data in parallel
  const [storageUsage, aiCredits, usageSummary, detailedUsage] = await Promise.all([
    getStorageUsage(user.id),
    getAiCredits(user.id),
    getUserUsageSummary(user.external_auth_id),
    getDetailedUsage(user.id),
  ]);

  return (
    <UsagePageClient
      subscription={subscription}
      storageUsage={storageUsage}
      aiCredits={aiCredits}
      usageSummary={usageSummary}
      detailedUsage={detailedUsage}
    />
  );
}
