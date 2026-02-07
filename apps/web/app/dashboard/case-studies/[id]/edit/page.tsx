import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getCaseStudyWithItems } from "@/lib/queries/case-studies";
import { getDocuments } from "@/lib/queries/documents";
import { getImagingStudies } from "@/lib/queries/imaging";
import { getProfiles } from "@/lib/queries/profile";
import { CaseStudyEditPageClient } from "./page-client";

interface CaseStudyEditPageProps {
  params: Promise<{ id: string }>;
}

export default async function CaseStudyEditPage({ params }: CaseStudyEditPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { activeProfile } = currentUser;

  if (!activeProfile) {
    redirect("/dashboard");
  }

  const { id } = await params;
  const caseStudy = await getCaseStudyWithItems(id);

  if (!caseStudy) {
    notFound();
  }

  // Fetch all profiles for selection
  const profiles = await getProfiles();

  // Fetch documents and imaging for the profile
  const documents = await getDocuments(caseStudy.profile_id);
  const imagingStudies = await getImagingStudies(caseStudy.profile_id);

  return (
    <CaseStudyEditPageClient
      caseStudy={caseStudy}
      profiles={profiles}
      documents={documents}
      imagingStudies={imagingStudies}
    />
  );
}
