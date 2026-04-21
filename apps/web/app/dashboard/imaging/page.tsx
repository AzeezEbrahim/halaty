import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getImagingStudies, type ImagingFilters } from "@/lib/queries/imaging";
import { ImagingPageClient } from "./page-client";

interface ImagingPageProps {
  searchParams: Promise<{
    search?: string;
    modality?: string;
    dateFrom?: string;
    dateTo?: string;
  }>;
}

export default async function ImagingPage({ searchParams }: ImagingPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { activeProfile } = currentUser;

  if (!activeProfile) {
    redirect("/dashboard");
  }

  const params = await searchParams;

  // Build filters from search params
  const filters: ImagingFilters = {};
  if (params.search) {
    filters.search = params.search;
  }
  if (params.modality && params.modality !== "all") {
    filters.modality = params.modality;
  }
  if (params.dateFrom) {
    filters.dateFrom = params.dateFrom;
  }
  if (params.dateTo) {
    filters.dateTo = params.dateTo;
  }

  const studies = await getImagingStudies(activeProfile.id, filters);

  return (
    <ImagingPageClient
      studies={studies}
      profileId={activeProfile.id}
      authUserId={currentUser.user.external_auth_id}
    />
  );
}
