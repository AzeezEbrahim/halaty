import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { ProfileSettingsForm } from "@/components/settings/profile-settings-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";

export default async function ProfileSettingsPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const activeProfile = currentUser.activeProfile;

  if (!activeProfile) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No Active Profile</CardTitle>
          <CardDescription>
            Please select a profile to manage settings.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Go to the Family section to create or select a profile.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Profile Settings</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Update your personal and medical information
        </p>
      </div>

      <ProfileSettingsForm profile={activeProfile} />
    </div>
  );
}
