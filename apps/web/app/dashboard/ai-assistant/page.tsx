import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { AIAssistantPageClient } from "./page-client";

/**
 * AI Assistant Page
 *
 * Profile-scoped AI chat (active profile only, not all family)
 * Access to: documents, medications, personal info, health data/lab results
 * Backend: Python AI service with RAG
 */
export default async function AIAssistantPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const activeProfile = currentUser.activeProfile
    ? {
        id: currentUser.activeProfile.id,
        firstName: currentUser.activeProfile.first_name,
        lastName: currentUser.activeProfile.last_name ?? "",
        avatarUrl: currentUser.activeProfile.avatar_url ?? null,
        avatarColor: currentUser.activeProfile.avatar_color ?? null,
        email: currentUser.user.email ?? null,
      }
    : null;

  const subscriptionTier = currentUser.subscription?.tier ?? 'free';

  return <AIAssistantPageClient activeProfile={activeProfile} subscriptionTier={subscriptionTier} />;
}
