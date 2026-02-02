import { redirect } from "next/navigation";
import {
  IconFileDescription,
  IconCamera,
  IconPill,
  IconUsers,
} from "@tabler/icons-react";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { getCurrentUser } from "@/lib/queries/user";
import { getDocuments } from "@/lib/queries/documents";
import { getImagingStudies } from "@/lib/queries/imaging";
import { QuickActionCard } from "@/components/dashboard/quick-action-card";
import { RecentDocumentsList } from "@/components/dashboard/recent-documents-list";
import { RecentImagingList } from "@/components/dashboard/recent-imaging-list";

export default async function DashboardPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const activeProfile = currentUser.activeProfile;

  // Build profile name for welcome message
  const profileName = activeProfile
    ? `${activeProfile.first_name}${activeProfile.last_name ? ` ${activeProfile.last_name}` : ""}`.trim()
    : null;

  // Fetch recent data if we have an active profile
  let recentDocuments: Awaited<ReturnType<typeof getDocuments>> = [];
  let recentImaging: Awaited<ReturnType<typeof getImagingStudies>> = [];

  if (activeProfile) {
    const [docs, imaging] = await Promise.all([
      getDocuments(activeProfile.id, { limit: 5 }),
      getImagingStudies(activeProfile.id, { limit: 5 }),
    ]);
    recentDocuments = docs;
    recentImaging = imaging;
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-4 lg:gap-8 lg:p-6">
      {/* Welcome Header */}
      <div>
        <h1 className="text-2xl font-semibold">
          Welcome{profileName ? `, ${profileName}` : ""}!
        </h1>
        <p className="text-muted-foreground">
          Manage your health records securely in one place.
        </p>
      </div>

      {/* Quick Actions */}
      <div>
        <h2 className="text-lg font-medium mb-4">Quick Actions</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <QuickActionCard
            title="Upload Document"
            description="Add medical records"
            icon={<IconFileDescription className="h-6 w-6" />}
            href="/dashboard/documents"
            variant="primary"
          />
          <QuickActionCard
            title="Upload Imaging"
            description="Add DICOM studies"
            icon={<IconCamera className="h-6 w-6" />}
            href="/dashboard/imaging"
            variant="success"
          />
          <QuickActionCard
            title="Add Medication"
            description="Track your medications"
            icon={<IconPill className="h-6 w-6" />}
            href="/dashboard/medications"
            variant="warning"
          />
          <QuickActionCard
            title="Manage Profiles"
            description="Family members"
            icon={<IconUsers className="h-6 w-6" />}
            href="/dashboard/family"
          />
        </div>
      </div>

      {/* Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Documents */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-medium">Recent Documents</CardTitle>
            {recentDocuments.length > 0 && (
              <a
                href="/dashboard/documents"
                className="text-sm text-primary hover:underline"
              >
                View all
              </a>
            )}
          </CardHeader>
          <CardContent>
            <RecentDocumentsList documents={recentDocuments} />
          </CardContent>
        </Card>

        {/* Recent Imaging */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-medium">Recent Imaging</CardTitle>
            {recentImaging.length > 0 && (
              <a
                href="/dashboard/imaging"
                className="text-sm text-primary hover:underline"
              >
                View all
              </a>
            )}
          </CardHeader>
          <CardContent>
            <RecentImagingList studies={recentImaging} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
