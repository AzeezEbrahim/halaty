import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getHealthDataStats } from "@/lib/queries/health-data";
import { HealthDataPageClient } from "./page-client";

export default async function HealthDataPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { activeProfile } = currentUser;

  const stats = await getHealthDataStats(activeProfile?.id);

  return (
    <HealthDataPageClient
      activeProfile={activeProfile}
      stats={stats}
    />
  );
}
