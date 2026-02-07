import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getCaseStudies } from "@/lib/queries/case-studies";
import { checkShareLimit } from "@/lib/queries/shares";
import { ShareCreatePageClient } from "./page-client";

interface ShareCreatePageProps {
  searchParams: Promise<{
    caseStudyId?: string;
  }>;
}

export default async function ShareCreatePage({ searchParams }: ShareCreatePageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const params = await searchParams;

  // Fetch case studies for selection
  const caseStudies = await getCaseStudies();

  // Check share limit
  const limitCheck = await checkShareLimit(currentUser.user.external_auth_id);

  return (
    <ShareCreatePageClient
      caseStudies={caseStudies}
      preselectedCaseStudyId={params.caseStudyId}
      limitCheck={limitCheck}
    />
  );
}
