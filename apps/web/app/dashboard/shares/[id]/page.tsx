import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getShareWithAnalytics, getShareAccessLogs } from "@/lib/queries/shares";
import { ShareDetailPageClient } from "./page-client";

interface ShareDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}

export default async function ShareDetailPage({ params, searchParams }: ShareDetailPageProps) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { id } = await params;
  const { page } = await searchParams;

  const share = await getShareWithAnalytics(id);

  if (!share) {
    notFound();
  }

  // Get access logs with pagination
  const currentPage = parseInt(page ?? "1", 10);
  const accessLogs = await getShareAccessLogs(id, currentPage, 20);

  return (
    <ShareDetailPageClient
      share={share}
      accessLogs={accessLogs}
      currentPage={currentPage}
    />
  );
}
