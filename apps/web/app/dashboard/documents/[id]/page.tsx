import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { IconArrowLeft, IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { getCurrentUser } from "@/lib/queries/user";
import {
  getDocument,
  getDocumentSignedUrl,
  getLabResultsForDocument,
  getMedicationsForDocument,
  getVitalSignsForDocument,
  getDiagnosesForDocument,
  getExtractionSourcesForDocument,
  getLatestProcessingJob,
  getAdjacentDocumentIds,
} from "@/lib/queries/documents";
import { DocumentDetailClient, DocumentAiPanel } from "./page-client";
import { BboxHighlightProvider } from "./bbox-context";
import { DocumentViewerWithBbox } from "./viewer-with-bbox";

interface DocumentDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}

function formatDate(dateString: string | null): string {
  if (!dateString) return "Not specified";
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default async function DocumentDetailPage({
  params,
  searchParams,
}: DocumentDetailPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { id } = await params;
  const { edit } = await searchParams;

  const document = await getDocument(id);

  if (!document) {
    notFound();
  }

  const [signedUrl, labResults, medications, vitalSigns, diagnoses, extractionSources, processingJob, adjacentDocs] =
    await Promise.all([
      getDocumentSignedUrl(document.file_path),
      getLabResultsForDocument(id),
      getMedicationsForDocument(id),
      getVitalSignsForDocument(id),
      getDiagnosesForDocument(id),
      getExtractionSourcesForDocument(id),
      getLatestProcessingJob(id),
      getAdjacentDocumentIds(id, document.profile_id),
    ]);

  const isEditMode = edit === "true";

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex items-start gap-4">
        <Button variant="ghost" size="icon" asChild className="mt-1">
          <Link href="/dashboard/documents">
            <IconArrowLeft className="h-5 w-5 rtl:-scale-x-100" />
            <span className="sr-only">Back to documents</span>
          </Link>
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-semibold truncate mb-1">{document.title}</h1>
          <p className="text-sm text-muted-foreground">
            {document.document_date ? `Document dated ${formatDate(document.document_date)}` : `Uploaded ${formatDate(document.created_at)}`}
          </p>
        </div>
        <DocumentDetailClient document={document} isEditMode={isEditMode} />
        <div className="flex items-center gap-1 mt-1">
          {adjacentDocs.prevId ? (
            <Button variant="outline" size="icon" asChild>
              <Link href={`/dashboard/documents/${adjacentDocs.prevId}`}>
                <IconChevronLeft className="h-4 w-4 rtl:-scale-x-100" />
                <span className="sr-only">Previous document</span>
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="icon" disabled>
              <IconChevronLeft className="h-4 w-4 rtl:-scale-x-100" />
            </Button>
          )}
          {adjacentDocs.nextId ? (
            <Button variant="outline" size="icon" asChild>
              <Link href={`/dashboard/documents/${adjacentDocs.nextId}`}>
                <IconChevronRight className="h-4 w-4 rtl:-scale-x-100" />
                <span className="sr-only">Next document</span>
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="icon" disabled>
              <IconChevronRight className="h-4 w-4 rtl:-scale-x-100" />
            </Button>
          )}
        </div>
      </div>

      {/* Main content — Viewer + AI Panel side by side */}
      <BboxHighlightProvider extractionSources={extractionSources}>
        <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
          {/* Document Viewer with bbox overlays */}
          <DocumentViewerWithBbox
            signedUrl={signedUrl}
            fileName={document.file_name}
            fileFormat={document.file_format}
            className="lg:sticky lg:top-4 min-h-[400px] sm:min-h-[600px] h-[calc(100vh-160px)]"
          />

          {/* AI Analysis Panel */}
          <DocumentAiPanel
            document={document}
            labResults={labResults}
            medications={medications}
            vitalSigns={vitalSigns}
            diagnoses={diagnoses}
            processingJob={processingJob}
          />
        </div>
      </BboxHighlightProvider>

    </div>
  );
}
