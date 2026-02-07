import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getCaseStudyWithItems } from "@/lib/queries/case-studies";
import { getDocuments } from "@/lib/queries/documents";
import { getImagingStudies } from "@/lib/queries/imaging";
import { getMedications } from "@/lib/queries/medications";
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

  // Fetch all data for the case study's profile
  const [documents, imagingStudies, medications] = await Promise.all([
    getDocuments(caseStudy.profile_id),
    getImagingStudies(caseStudy.profile_id),
    getMedications(caseStudy.profile_id),
  ]);

  // Derive initial data from existing items
  const selectedImagingIds = caseStudy.items
    .filter((item) => item.imaging_study_id)
    .map((item) => item.imaging_study_id as string);
  const selectedDocumentIds = caseStudy.items
    .filter((item) => item.document_id)
    .map((item) => item.document_id as string);
  const selectedMedicationIds = caseStudy.items
    .filter((item) => item.medication_id)
    .map((item) => item.medication_id as string);

  return (
    <CaseStudyEditPageClient
      caseStudyId={caseStudy.id}
      profileId={caseStudy.profile_id}
      documents={documents}
      imagingStudies={imagingStudies}
      medications={medications}
      initialData={{
        title: caseStudy.title,
        notes: caseStudy.description || "",
        selectedImagingIds,
        selectedDocumentIds,
        selectedMedicationIds,
      }}
    />
  );
}
