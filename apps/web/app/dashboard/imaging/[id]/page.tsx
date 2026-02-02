import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import {
  IconArrowLeft,
  IconDownload,
  IconMaximize,
} from "@tabler/icons-react";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { getCurrentUser } from "@/lib/queries/user";
import { getImagingStudy } from "@/lib/queries/imaging";
import { ImagingDetailClient } from "./page-client";
import { IMAGING_MODALITY_LABELS } from "@/lib/constants/imaging";

interface ImagingDetailPageProps {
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

export default async function ImagingDetailPage({
  params,
  searchParams,
}: ImagingDetailPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { id } = await params;
  const { edit } = await searchParams;

  const study = await getImagingStudy(id);

  if (!study) {
    notFound();
  }

  // Collect instance IDs for all instances - use stable API URLs for caching
  const instanceIds: string[] = [];
  for (const series of study.series) {
    for (const instance of series.instances) {
      instanceIds.push(instance.id);
    }
  }

  // Convert to stable API URLs that can be cached
  const instanceUrls = instanceIds.map((id) => `/api/imaging/instance/${id}`);

  const modalityLabel = IMAGING_MODALITY_LABELS[study.modality] ?? study.modality;
  const isEditMode = edit === "true";

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/dashboard/imaging">
            <IconArrowLeft className="h-5 w-5" />
            <span className="sr-only">Back to imaging</span>
          </Link>
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold truncate">{study.title}</h1>
            <Badge variant="secondary">{modalityLabel}</Badge>
          </div>
          <p className="text-muted-foreground">
            {study.study_date
              ? `Study date: ${formatDate(study.study_date)}`
              : `Uploaded on ${formatDate(study.created_at)}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href={`/api/imaging/${id}/download`} download>
              <IconDownload className="mr-2 h-4 w-4" />
              Download
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href={`/dashboard/imaging/${id}/viewer`}>
              <IconMaximize className="mr-2 h-4 w-4" />
              Advanced Viewer
            </Link>
          </Button>
        </div>
      </div>

      {/* Content Grid - DICOM Viewer + Study Info Card */}
      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
        <ImagingDetailClient
          study={study}
          instanceUrls={instanceUrls}
          isEditMode={isEditMode}
        />
      </div>
    </div>
  );
}
