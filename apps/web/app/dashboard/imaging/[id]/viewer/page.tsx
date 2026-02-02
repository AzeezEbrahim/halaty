import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getImagingStudy } from "@/lib/queries/imaging";
import { AdvancedDicomViewer } from "@/components/imaging/advanced-dicom-viewer";

interface AdvancedViewerPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdvancedViewerPage({
  params,
}: AdvancedViewerPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { id } = await params;
  const study = await getImagingStudy(id);

  if (!study) {
    notFound();
  }

  // Prepare series data with instance URLs
  // Format series description like eUnity: "302: dADC" (number: description)
  const seriesData = study.series.map((series, index) => {
    const seriesNum = series.series_number ?? index + 1;
    const desc = series.series_description;
    // Format: "302: dADC" if we have both, or "Series 302" if no description
    const displayName = desc
      ? `${seriesNum}: ${desc}`
      : `Series ${seriesNum}`;

    return {
      id: series.id,
      seriesNumber: series.series_number,
      description: displayName,
      modality: series.modality,
      instanceCount: series.instances.length,
      instances: series.instances.map((instance) => ({
        id: instance.id,
        instanceNumber: instance.instance_number,
        url: `/api/imaging/instance/${instance.id}`,
      })),
    };
  });

  return (
    <AdvancedDicomViewer
      studyId={study.id}
      studyTitle={study.title}
      studyDate={study.study_date}
      modality={study.modality}
      bodyPart={study.body_part}
      series={seriesData}
    />
  );
}
