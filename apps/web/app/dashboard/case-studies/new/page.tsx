import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getDocuments } from "@/lib/queries/documents";
import { getImagingStudies } from "@/lib/queries/imaging";
import { getProfiles } from "@/lib/queries/profile";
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

  // Fetch all profiles for selection
  const profiles = await getProfiles();

  // Fetch documents and imaging for the active profile
  const documents = await getDocuments(activeProfile.id);
  const imagingStudies = await getImagingStudies(activeProfile.id);

  return (
    <CaseStudyNewPageClient
      profiles={profiles}
      documents={documents}
      imagingStudies={imagingStudies}
      defaultProfileId={activeProfile.id}
    />
  );
}
