import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getCaseStudies, type CaseStudyFilters } from "@/lib/queries/case-studies";
import { CaseStudiesPageClient } from "./page-client";

interface CaseStudiesPageProps {
  searchParams: Promise<{
    search?: string;
    shareStatus?: string;
    dateFrom?: string;
    dateTo?: string;
  }>;
}

export default async function CaseStudiesPage({ searchParams }: CaseStudiesPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  if (!currentUser.activeProfile) {
    redirect("/dashboard");
  }

  const params = await searchParams;

  // Build filters from search params
  const filters: CaseStudyFilters = {};
  if (params.search) {
    filters.search = params.search;
  }
  if (params.shareStatus && params.shareStatus !== "all") {
    filters.shareStatus = params.shareStatus as CaseStudyFilters["shareStatus"];
  }
  if (params.dateFrom) {
    filters.dateFrom = params.dateFrom;
  }
  if (params.dateTo) {
    filters.dateTo = params.dateTo;
  }

  const caseStudies = await getCaseStudies(currentUser.activeProfile.id, filters);

  return (
    <CaseStudiesPageClient
      caseStudies={caseStudies}
      authUserId={currentUser.user.external_auth_id}
    />
  );
}
