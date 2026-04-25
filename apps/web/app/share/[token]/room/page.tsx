import type { Metadata } from "next";
import { ConsultationRoomPageClient } from "./page-client";

export const metadata: Metadata = {
  title: "Consultation Room — Halaty",
  // Don't index a live call page.
  robots: { index: false, follow: false },
};

export default async function ConsultationRoomPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <ConsultationRoomPageClient shareToken={token} />;
}
