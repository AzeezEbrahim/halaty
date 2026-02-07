import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getCaseStudyWithDetails } from "@/lib/queries/case-studies";
import { CaseStudyDetailPageClient } from "./page-client";

interface CaseStudyDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function CaseStudyDetailPage({ params }: CaseStudyDetailPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { id } = await params;
  const caseStudy = await getCaseStudyWithDetails(id);

  if (!caseStudy) {
    notFound();
  }

  return (
    <CaseStudyDetailPageClient
      caseStudy={caseStudy}
      authUserId={currentUser.user.external_auth_id}
    />
  );
}
