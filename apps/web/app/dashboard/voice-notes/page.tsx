import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getVoiceNotes } from "@/lib/queries/voice-notes";
import { VoiceNotesPageClient } from "./page-client";

export default async function VoiceNotesPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const activeProfile = currentUser.activeProfile;

  if (!activeProfile) {
    redirect("/dashboard?setup=profile");
  }

  const voiceNotes = await getVoiceNotes(activeProfile.id);

  // Pass subscription's max voice note duration to enforce client-side auto-stop
  const maxVoiceNoteDuration = currentUser.subscription?.max_voice_note_duration_seconds ?? 300;

  return (
    <VoiceNotesPageClient
      voiceNotes={voiceNotes}
      profileId={activeProfile.id}
      maxDurationSeconds={maxVoiceNoteDuration}
    />
  );
}
