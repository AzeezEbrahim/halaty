import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getImagingStudy } from "@/lib/queries/imaging";
import { OhifIframeViewer } from "@/components/imaging/ohif-iframe-viewer";

interface ViewerPageProps {
  params: Promise<{ id: string }>;
}

export default async function ViewerPage({ params }: ViewerPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { id } = await params;
  const study = await getImagingStudy(id);

  if (!study) {
    notFound();
  }

  const iframeSrc = `/ohif/viewer?StudyInstanceUIDs=${encodeURIComponent(study.study_instance_uid)}`;

  return (
    <div className="flex flex-1 flex-col h-full">
      <OhifIframeViewer src={iframeSrc} studyTitle={study.title} studyInstanceUid={study.study_instance_uid} />
    </div>
  );
}
