import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getImagingStudy } from "@/lib/queries/imaging";
import { ImagingDetailClient } from "./page-client";

interface ImagingDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}

export default async function ImagingDetailPage({
  params,
  searchParams,
}: ImagingDetailPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  if (!currentUser.activeProfile) {
    notFound();
  }

  const { id } = await params;
  const { edit } = await searchParams;

  const study = await getImagingStudy(id, currentUser.activeProfile.id);

  if (!study) {
    notFound();
  }

  const isEditMode = edit === "true";
  const iframeSrc = `/ohif/viewer?StudyInstanceUIDs=${encodeURIComponent(study.study_instance_uid)}`;

  return (
    <ImagingDetailClient
      study={study}
      isEditMode={isEditMode}
      iframeSrc={iframeSrc}
      studyInstanceUid={study.study_instance_uid}
    />
  );
}
