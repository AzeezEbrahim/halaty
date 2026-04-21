import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getMedications, type MedicationFilters } from "@/lib/queries/medications";
import { MedicationsPageClient } from "./page-client";

interface MedicationsPageProps {
  searchParams: Promise<{
    status?: string;
    search?: string;
  }>;
}

export default async function MedicationsPage({ searchParams }: MedicationsPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const activeProfile = currentUser.activeProfile;

  if (!activeProfile) {
    redirect("/dashboard?setup=profile");
  }

  const params = await searchParams;

  // Build filters from search params
  const filters: MedicationFilters = {};

  if (params.status === "active") {
    filters.isActive = true;
  } else if (params.status === "inactive") {
    filters.isActive = false;
  }

  if (params.search) {
    filters.search = params.search;
  }

  // Fetch medications
  const medications = await getMedications(activeProfile.id, filters);

  return (
    <MedicationsPageClient
      medications={medications}
      profileId={activeProfile.id}
    />
  );
}
