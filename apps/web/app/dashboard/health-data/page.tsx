import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getProfiles } from "@/lib/queries/profile";
import {
  getLabResults,
  getUniqueTestNames,
  getHealthDataStats,
  getVitalSigns,
  getDiagnoses,
  getAISuggestedMedications,
} from "@/lib/queries/health-data";
import { HealthDataPageClient } from "./page-client";

export default async function HealthDataPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { activeProfile } = currentUser;

  // Fetch data in parallel
  // Lab results + vitals for tabs (limited), trend data is fetched client-side via hooks
  const [profiles, labResults, testNames, stats, vitalSigns, diagnoses, medications] = await Promise.all([
    getProfiles(),
    getLabResults({ profileId: activeProfile?.id, limit: 30 }),
    getUniqueTestNames(activeProfile?.id),
    getHealthDataStats(activeProfile?.id),
    getVitalSigns({ profileId: activeProfile?.id, limit: 20 }),
    getDiagnoses({ profileId: activeProfile?.id, limit: 30 }),
    getAISuggestedMedications({ profileId: activeProfile?.id, limit: 30 }),
  ]);

  return (
    <HealthDataPageClient
      profiles={profiles}
      activeProfile={activeProfile}
      labResults={labResults}
      testNames={testNames}
      stats={stats}
      vitalSigns={vitalSigns}
      diagnoses={diagnoses}
      medications={medications}
    />
  );
}
