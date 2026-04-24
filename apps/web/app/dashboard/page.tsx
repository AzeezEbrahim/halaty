import Link from "next/link";
import { redirect } from "next/navigation";
import {
  IconFolder,
  IconRadioactive,
  IconPill,
  IconUsers,
  IconMicrophone,
} from "@tabler/icons-react";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { getCurrentUser } from "@/lib/queries/user";
import { getDocuments } from "@/lib/queries/documents";
import { getImagingStudies } from "@/lib/queries/imaging";
import { getLabResults } from "@/lib/queries/health-data";
import { getVoiceNotes } from "@/lib/queries/voice-notes";
import { QuickActionCard } from "@/components/dashboard/quick-action-card";
import { DashboardTour } from "@/components/dashboard/dashboard-tour";
import { RecentDocumentsList } from "@/components/dashboard/recent-documents-list";
import { RecentImagingList } from "@/components/dashboard/recent-imaging-list";
import { RecentLabResultsList } from "@/components/dashboard/recent-lab-results-list";
import { RecentVoiceNotesList } from "@/components/dashboard/recent-voice-notes-list";
import { getTranslations } from "@/lib/i18n/server";

export default async function DashboardPage() {
  const [currentUser, t] = await Promise.all([
    getCurrentUser(),
    getTranslations(),
  ]);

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
  let recentLabResults: Awaited<ReturnType<typeof getLabResults>> = [];
  let recentVoiceNotes: Awaited<ReturnType<typeof getVoiceNotes>> = [];

  if (activeProfile) {
    const [docs, imaging, labs, voiceNotes] = await Promise.all([
      getDocuments(activeProfile.id, { limit: 5 }),
      getImagingStudies(activeProfile.id, { limit: 5 }),
      getLabResults({ profileId: activeProfile.id, limit: 5 }),
      getVoiceNotes(activeProfile.id, { limit: 5 }),
    ]);
    recentDocuments = docs;
    recentImaging = imaging;
    recentLabResults = labs;
    recentVoiceNotes = voiceNotes;
  }

  return (
    <div id="tour-dashboard-overview" className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Welcome Header */}
      <div>
        <h1 className="text-2xl font-semibold">
          {t("dashboard.welcome")}{profileName ? `, ${profileName}` : ""}!
        </h1>
        <p className="text-muted-foreground">
          {t("dashboard.subtitle")}
        </p>
      </div>

      {/* Quick Actions */}
      <div>
        <h2 className="text-lg font-medium mb-4">{t("dashboard.quickActions")}</h2>
        <div id="tour-quick-actions" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <QuickActionCard
            title={t("dashboard.actions.uploadDocument")}
            description={t("dashboard.actions.uploadDocumentDesc")}
            icon={<IconFolder className="h-6 w-6" />}
            href="/dashboard/documents"
            variant="primary"
          />
          <QuickActionCard
            title={t("dashboard.actions.uploadImaging")}
            description={t("dashboard.actions.uploadImagingDesc")}
            icon={<IconRadioactive className="h-6 w-6" />}
            href="/dashboard/imaging"
          />
          <QuickActionCard
            title={t("dashboard.actions.addMedication")}
            description={t("dashboard.actions.addMedicationDesc")}
            icon={<IconPill className="h-6 w-6" />}
            href="/dashboard/medications"
          />
          <QuickActionCard
            title={t("dashboard.actions.recordVoiceNote")}
            description={t("dashboard.actions.recordVoiceNoteDesc")}
            icon={<IconMicrophone className="h-6 w-6" />}
            href="/dashboard/voice-notes"
          />
        </div>
      </div>

      {/* Recent Activity */}
      <div className="grid gap-6 md:grid-cols-2 min-w-0">
        {/* Recent Documents */}
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-medium">{t("dashboard.recentDocuments")}</CardTitle>
            {recentDocuments.length > 0 && (
              <Link
                href="/dashboard/documents"
                className="text-sm text-primary hover:underline shrink-0"
              >
                {t("dashboard.viewAll")}
              </Link>
            )}
          </CardHeader>
          <CardContent>
            <RecentDocumentsList documents={recentDocuments} />
          </CardContent>
        </Card>

        {/* Recent Imaging */}
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-medium">{t("dashboard.recentImaging")}</CardTitle>
            {recentImaging.length > 0 && (
              <Link
                href="/dashboard/imaging"
                className="text-sm text-primary hover:underline shrink-0"
              >
                {t("dashboard.viewAll")}
              </Link>
            )}
          </CardHeader>
          <CardContent>
            <RecentImagingList studies={recentImaging} />
          </CardContent>
        </Card>

        {/* Recent Voice Notes */}
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-medium">{t("dashboard.recentVoiceNotes")}</CardTitle>
            {recentVoiceNotes.length > 0 && (
              <Link
                href="/dashboard/voice-notes"
                className="text-sm text-primary hover:underline shrink-0"
              >
                {t("dashboard.viewAll")}
              </Link>
            )}
          </CardHeader>
          <CardContent>
            <RecentVoiceNotesList voiceNotes={recentVoiceNotes} />
          </CardContent>
        </Card>

        {/* Recent Lab Results */}
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-medium">{t("dashboard.recentLabResults")}</CardTitle>
            {recentLabResults.length > 0 && (
              <Link
                href="/dashboard/health-data"
                className="text-sm text-primary hover:underline shrink-0"
              >
                {t("dashboard.viewAll")}
              </Link>
            )}
          </CardHeader>
          <CardContent>
            <RecentLabResultsList labResults={recentLabResults} />
          </CardContent>
        </Card>
      </div>

      <DashboardTour onboardingCompletedAt={currentUser.user.onboarding_completed_at} />
    </div>
  );
}
