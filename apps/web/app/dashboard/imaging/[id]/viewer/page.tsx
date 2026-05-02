import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getImagingStudy } from "@/lib/queries/imaging";
import { ViewerClient } from "./page-client";

interface ViewerPageProps {
  params: Promise<{ id: string }>;
}

export default async function ViewerPage({ params }: ViewerPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  if (!currentUser.activeProfile) {
    notFound();
  }

  const { id } = await params;
  const study = await getImagingStudy(id, currentUser.activeProfile.id);

  if (!study) {
    notFound();
  }

  const iframeSrc = `/ohif/viewer?StudyInstanceUIDs=${encodeURIComponent(study.study_instance_uid)}`;

  return (
    <ViewerClient
      studyId={id}
      studyTitle={study.title}
      iframeSrc={iframeSrc}
      studyInstanceUid={study.study_instance_uid}
    />
  );
}
