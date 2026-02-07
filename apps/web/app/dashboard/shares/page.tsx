import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getShares, getShareStats, type ShareFilters } from "@/lib/queries/shares";
import { getCaseStudies } from "@/lib/queries/case-studies";
import { SharesPageClient } from "./page-client";

interface SharesPageProps {
  searchParams: Promise<{
    search?: string;
    status?: string;
    caseStudyId?: string;
    dateFrom?: string;
    dateTo?: string;
  }>;
}

export default async function SharesPage({ searchParams }: SharesPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const params = await searchParams;

  // Build filters from search params
  const filters: ShareFilters = {};

  if (params.status && params.status !== "all") {
    filters.status = params.status as ShareFilters["status"];
  }

  if (params.search) {
    filters.search = params.search;
  }

  if (params.caseStudyId) {
    filters.caseStudyId = params.caseStudyId;
  }

  if (params.dateFrom) {
    filters.dateFrom = params.dateFrom;
  }

  if (params.dateTo) {
    filters.dateTo = params.dateTo;
  }

  // Fetch shares and stats in parallel
  const [shares, stats, caseStudies] = await Promise.all([
    getShares(filters),
    getShareStats(),
    getCaseStudies(), // For the case study filter dropdown
  ]);

  return (
    <SharesPageClient
      shares={shares}
      stats={stats}
      caseStudies={caseStudies}
      authUserId={currentUser.user.external_auth_id}
    />
  );
}
