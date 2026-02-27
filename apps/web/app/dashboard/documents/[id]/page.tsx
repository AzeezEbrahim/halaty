import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { IconArrowLeft } from "@tabler/icons-react";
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
} from "@/lib/queries/documents";
import { DocumentViewer } from "@/components/documents/document-viewer";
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

  const isPdf = document.file_format.toLowerCase() === "pdf";

  const [signedUrl, labResults, medications, vitalSigns, diagnoses, extractionSources, processingJob] =
    await Promise.all([
      getDocumentSignedUrl(document.file_path),
      getLabResultsForDocument(id),
      getMedicationsForDocument(id),
      getVitalSignsForDocument(id),
      getDiagnosesForDocument(id),
      getExtractionSourcesForDocument(id),
      getLatestProcessingJob(id),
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
      </div>

      {/* Main content — Viewer + AI Panel side by side */}
      <BboxHighlightProvider extractionSources={extractionSources}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(380px,1fr)]">
          {/* Document Viewer with bbox overlays */}
          {isPdf ? (
            <DocumentViewer
              signedUrl={signedUrl}
              fileName={document.file_name}
              fileFormat={document.file_format}
              className="lg:sticky lg:top-4 min-h-[400px] sm:min-h-[600px] h-[calc(100vh-160px)]"
            />
          ) : (
            <DocumentViewerWithBbox
              signedUrl={signedUrl}
              fileName={document.file_name}
              fileFormat={document.file_format}
              className="lg:sticky lg:top-4 min-h-[400px] sm:min-h-[600px] h-[calc(100vh-160px)]"
            />
          )}

          {/* AI Analysis Panel */}
          <DocumentAiPanel
            document={document}
            labResults={labResults}
            medications={medications}
            vitalSigns={vitalSigns}
            diagnoses={diagnoses}
            processingJob={processingJob}
            isPdf={isPdf}
          />
        </div>
      </BboxHighlightProvider>

      {/* Document Metadata — full width below */}
      <DocumentDetailClient document={document} isEditMode={isEditMode} />
    </div>
  );
}
