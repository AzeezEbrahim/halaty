import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import {
  IconArrowLeft,
  IconCalendar,
  IconRadar,
  IconDownload,
  IconMaximize,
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
import { getImagingStudy } from "@/lib/queries/imaging";
import { ImagingDetailClient } from "./page-client";

interface ImagingDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}

const MODALITY_LABELS: Record<string, string> = {
  CT: "CT Scan",
  MR: "MRI",
  XR: "X-Ray",
  US: "Ultrasound",
  MG: "Mammography",
  PT: "PET Scan",
  NM: "Nuclear Medicine",
  CR: "Computed Radiography",
  DX: "Digital X-Ray",
  OT: "Other",
};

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
    redirect("/login");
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
  const instanceUrls = instanceIds.map(id => `/api/imaging/instance/${id}`);

  const modalityLabel = MODALITY_LABELS[study.modality] ?? study.modality;
  const isEditMode = edit === "true";
  const instanceCount = study.series.reduce(
    (sum, s) => sum + s.instances.length,
    0
  );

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

      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
        {/* DICOM Viewer or Details */}
        <ImagingDetailClient
          study={study}
          instanceUrls={instanceUrls}
          isEditMode={isEditMode}
        />

        {/* Study Info Card (shown in view mode) */}
        {!isEditMode && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <IconRadar className="h-5 w-5" />
                Study Information
              </CardTitle>
              <CardDescription>
                Details about this imaging study
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground">Modality</p>
                  <p className="font-medium">{modalityLabel}</p>
                </div>
                {study.body_part && (
                  <div>
                    <p className="text-muted-foreground">Body Part</p>
                    <p className="font-medium">{study.body_part}</p>
                  </div>
                )}
                <div>
                  <p className="text-muted-foreground">Series</p>
                  <p className="font-medium">{study.series.length}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Images</p>
                  <p className="font-medium">{instanceCount}</p>
                </div>
                {study.study_date && (
                  <div className="col-span-2">
                    <p className="text-muted-foreground flex items-center gap-1">
                      <IconCalendar className="h-3.5 w-3.5" />
                      Study Date
                    </p>
                    <p className="font-medium">{formatDate(study.study_date)}</p>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t">
                <Button variant="outline" asChild className="w-full">
                  <Link href={`/dashboard/imaging/${id}?edit=true`}>
                    Edit Study Details
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
