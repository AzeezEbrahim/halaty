import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getCaseStudyWithDetails } from "@/lib/queries/case-studies";
import { getVoiceNote } from "@/lib/queries/voice-notes";
import { CaseStudyDetailPageClient } from "./page-client";
import type { ProfileVisibility } from "@workspace/types/schemas";

interface CaseStudyDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function CaseStudyDetailPage({ params }: CaseStudyDetailPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  if (!currentUser.activeProfile) {
    notFound();
  }

  const { id } = await params;
  const caseStudy = await getCaseStudyWithDetails(id, currentUser.activeProfile.id);

  if (!caseStudy) {
    notFound();
  }

  const voiceNoteId = caseStudy.voice_note_id ?? null;
  const profileVisibility = (caseStudy.profile_visibility as unknown as ProfileVisibility | null) ?? null;

  // Fetch voice note details if attached
  const voiceNote = voiceNoteId ? await getVoiceNote(voiceNoteId) : null;

  return (
    <CaseStudyDetailPageClient
      caseStudy={caseStudy}
      authUserId={currentUser.user.external_auth_id}
      voiceNote={voiceNote ? { id: voiceNote.id, title: voiceNote.title, durationSeconds: voiceNote.duration_seconds } : null}
      profileVisibility={profileVisibility}
    />
  );
}
