import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getCaseStudyWithItems } from "@/lib/queries/case-studies";
import { getDocuments } from "@/lib/queries/documents";
import { getImagingStudies } from "@/lib/queries/imaging";
import { getMedications } from "@/lib/queries/medications";
import { getVoiceNotes } from "@/lib/queries/voice-notes";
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
  const [documents, imagingStudies, medications, voiceNotes] = await Promise.all([
    getDocuments(caseStudy.profile_id),
    getImagingStudies(caseStudy.profile_id),
    getMedications(caseStudy.profile_id),
    getVoiceNotes(caseStudy.profile_id),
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

  // Build documentImagingLinks from existing linked items
  const documentImagingLinks: Record<string, string> = {};
  for (const item of caseStudy.items) {
    if (item.document_id && item.linked_imaging_item_id) {
      const linkedImaging = caseStudy.items.find(
        (i) => i.id === item.linked_imaging_item_id
      );
      if (linkedImaging?.imaging_study_id) {
        documentImagingLinks[item.document_id] = linkedImaging.imaging_study_id;
      }
    }
  }

  return (
    <CaseStudyEditPageClient
      caseStudyId={caseStudy.id}
      profileId={caseStudy.profile_id}
      profile={activeProfile}
      documents={documents}
      imagingStudies={imagingStudies}
      medications={medications}
      voiceNotes={voiceNotes}
      maxVoiceNoteDurationSeconds={currentUser.subscription?.max_voice_note_duration_seconds ?? 300}
      initialData={{
        title: caseStudy.title,
        notes: caseStudy.description || "",
        selectedImagingIds,
        selectedDocumentIds,
        selectedMedicationIds,
        documentImagingLinks,
        selectedVoiceNoteId: caseStudy.voice_note_id ?? null,
        profileVisibility: (caseStudy.profile_visibility as Record<string, boolean> | null) as {
          showProfileImage: boolean;
          showName: boolean;
          showContactInfo: boolean;
          showDateOfBirth: boolean;
          showGender: boolean;
          showBloodType: boolean;
          showAllergies: boolean;
          showChronicConditions: boolean;
          showMeasurements: boolean;
          showImportantNotes: boolean;
        } | undefined ?? undefined,
      }}
    />
  );
}
