import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getShare, getShareAccessLogs, getShareAccessMapData } from "@/lib/queries/shares";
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

  const share = await getShare(id);

  if (!share) {
    notFound();
  }

  // Get access logs and map data in parallel
  const currentPage = parseInt(page ?? "1", 10);
  const [accessLogs, mapPoints] = await Promise.all([
    getShareAccessLogs(id, currentPage, 20),
    getShareAccessMapData(id),
  ]);

  return (
    <ShareDetailPageClient
      share={share}
      accessLogs={accessLogs}
      currentPage={currentPage}
      mapPoints={mapPoints}
    />
  );
}
