import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getCaseStudies } from "@/lib/queries/case-studies";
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

  if (!currentUser.activeProfile) {
    redirect("/dashboard");
  }

  const params = await searchParams;

  // Fetch case studies for selection
  const caseStudies = await getCaseStudies(currentUser.activeProfile.id);

  return (
    <ShareCreatePageClient
      caseStudies={caseStudies}
      preselectedCaseStudyId={params.caseStudyId}
    />
  );
}
