import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getDocuments, type DocumentFilters } from "@/lib/queries/documents";
import { DocumentsPageClient } from "./page-client";

interface DocumentsPageProps {
  searchParams: Promise<{
    search?: string;
    format?: string;
    dateFrom?: string;
    dateTo?: string;
    hospital?: string;
    doctor?: string;
  }>;
}

export default async function DocumentsPage({ searchParams }: DocumentsPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { activeProfile } = currentUser;

  if (!activeProfile) {
    redirect("/dashboard");
  }

  const params = await searchParams;

  // Build filters from search params
  const filters: DocumentFilters = {};
  if (params.search) {
    filters.search = params.search;
  }
  if (params.format && params.format !== "all") {
    filters.fileFormat = params.format;
  }
  if (params.dateFrom) {
    filters.dateFrom = params.dateFrom;
  }
  if (params.dateTo) {
    filters.dateTo = params.dateTo;
  }
  if (params.hospital) {
    filters.hospitalName = params.hospital;
  }
  if (params.doctor) {
    filters.doctorName = params.doctor;
  }

  const documents = await getDocuments(activeProfile.id, filters);

  return (
    <DocumentsPageClient
      documents={documents}
      profileId={activeProfile.id}
      authUserId={currentUser.user.external_auth_id}
    />
  );
}
