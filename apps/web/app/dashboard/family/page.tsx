import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getProfiles, getProfileWithStats } from "@/lib/queries/profile";
import { FamilyPageClient } from "./page-client";

export default async function FamilyPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  // Get all profiles for the user
  const profiles = await getProfiles(currentUser.user.id);

  // Get stats for each profile
  const profilesWithStats = await Promise.all(
    profiles.map((profile) => getProfileWithStats(profile.id))
  );

  // Filter out any null results and ensure type safety
  const validProfiles = profilesWithStats.filter(
    (p): p is NonNullable<typeof p> => p !== null
  );

  return (
    <FamilyPageClient
      profiles={validProfiles}
      activeProfileId={currentUser.activeProfile?.id ?? null}
      userId={currentUser.user.id}
    />
  );
}
