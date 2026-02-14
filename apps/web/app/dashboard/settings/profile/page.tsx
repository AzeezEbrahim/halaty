import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { ProfileSettingsForm } from "@/components/settings/profile-settings-form";
import { getTranslations } from "@/lib/i18n/server";
import { getProfileCompletion } from "@/lib/utils/profile-completion";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";

export default async function ProfileSettingsPage() {
  const [currentUser, t] = await Promise.all([
    getCurrentUser(),
    getTranslations(),
  ]);

  if (!currentUser) {
    redirect("/signup");
  }

  const activeProfile = currentUser.activeProfile;

  if (!activeProfile) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.noActiveProfile")}</CardTitle>
          <CardDescription>
            {t("settings.noActiveProfileDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            {t("settings.goToFamily")}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{t("settings.profileSettings")}</h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t("settings.profileSettingsDesc")}
        </p>
      </div>

      <ProfileSettingsForm key={activeProfile.id} profile={activeProfile} completion={getProfileCompletion(activeProfile)} />
    </div>
  );
}
