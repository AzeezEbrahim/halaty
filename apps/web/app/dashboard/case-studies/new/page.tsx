import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getDocuments } from "@/lib/queries/documents";
import { getImagingStudies } from "@/lib/queries/imaging";
import { getMedications } from "@/lib/queries/medications";
import { getVoiceNotes } from "@/lib/queries/voice-notes";
import { CaseStudyNewPageClient } from "./page-client";

export default async function CaseStudyNewPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { activeProfile } = currentUser;

  if (!activeProfile) {
    redirect("/dashboard");
  }

  // Fetch all data for the active profile in parallel
  const [documents, imagingStudies, medications, voiceNotes] = await Promise.all([
    getDocuments(activeProfile.id),
    getImagingStudies(activeProfile.id),
    getMedications(activeProfile.id),
    getVoiceNotes(activeProfile.id),
  ]);

  return (
    <CaseStudyNewPageClient
      profileId={activeProfile.id}
      profile={activeProfile}
      documents={documents}
      imagingStudies={imagingStudies}
      medications={medications}
      voiceNotes={voiceNotes}
      maxVoiceNoteDurationSeconds={currentUser.subscription?.max_voice_note_duration_seconds ?? 300}
    />
  );
}
