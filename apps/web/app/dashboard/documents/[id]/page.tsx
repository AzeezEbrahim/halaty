import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import {
  IconArrowLeft,
  IconCalendar,
  IconBuilding,
  IconStethoscope,
  IconFile,
  IconFileTypePdf,
  IconPhoto,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { getCurrentUser } from "@/lib/queries/user";
import { getDocument, getDocumentSignedUrl } from "@/lib/queries/documents";
import { DocumentViewer } from "@/components/documents/document-viewer";
import { DocumentDetailClient } from "./page-client";

interface DocumentDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}

const formatIcons: Record<string, React.ElementType> = {
  pdf: IconFileTypePdf,
  jpg: IconPhoto,
  png: IconPhoto,
};

function formatFileSize(bytes: number | null): string {
  if (!bytes) return "Unknown size";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
    redirect("/login");
  }

  const { id } = await params;
  const { edit } = await searchParams;

  const document = await getDocument(id);

  if (!document) {
    notFound();
  }

  const signedUrl = await getDocumentSignedUrl(document.file_path);
  const FormatIcon = formatIcons[document.file_format] ?? IconFile;
  const isEditMode = edit === "true";

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/dashboard/documents">
            <IconArrowLeft className="h-5 w-5" />
            <span className="sr-only">Back to documents</span>
          </Link>
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-semibold truncate">{document.title}</h1>
          <p className="text-muted-foreground">
            Uploaded on {formatDate(document.created_at)}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
        {/* Document Viewer */}
        <DocumentViewer
          signedUrl={signedUrl}
          fileName={document.file_name}
          fileFormat={document.file_format as "pdf" | "jpg" | "png"}
          className="lg:sticky lg:top-4"
        />

        {/* Document Details / Edit Form */}
        <DocumentDetailClient document={document} isEditMode={isEditMode} />
      </div>
    </div>
  );
}
