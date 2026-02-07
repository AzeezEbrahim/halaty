import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { AIAssistantPageClient } from "./page-client";

/**
 * AI Assistant Page
 *
 * Planned functionality:
 * - Profile-scoped AI chat (active profile only, not all family)
 * - Access to: documents, medications, personal info, health data/lab results
 * - Backend: GLM (configured in lib/ai/config.ts)
 * - Better than generic ChatGPT because health context is pre-loaded
 */
export default async function AIAssistantPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  return <AIAssistantPageClient />;
}
