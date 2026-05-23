import { Suspense } from "react";
import { PublicSharePageClient } from "./page-client";
import { ShareErrorBoundary } from "@/components/shares/public/share-error-boundary";

interface PublicSharePageProps {
  params: Promise<{ token: string }>;
}

/**
 * Public share page - no authentication required.
 * This page renders a shared medical case study for external viewing.
 */
export default async function PublicSharePage({ params }: PublicSharePageProps) {
  const { token } = await params;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            <p className="text-muted-foreground">Loading medical report...</p>
          </div>
        </div>
      }
    >
      <ShareErrorBoundary>
        <PublicSharePageClient token={token} />
      </ShareErrorBoundary>
    </Suspense>
  );
}

export const metadata = {
  title: "Shared Medical Report | Halaty",
  description: "View a shared medical case study report",
  robots: { index: false, follow: false },
};
