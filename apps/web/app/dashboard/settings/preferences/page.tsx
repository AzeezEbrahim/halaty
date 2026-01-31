import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { PreferencesForm } from "@/components/settings/preferences-form";

export default async function PreferencesSettingsPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/login");
  }

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-lg font-medium">Preferences</h2>
        <p className="text-sm text-muted-foreground">
          Customize your experience and display settings.
        </p>
      </div>

      <PreferencesForm />
    </div>
  );
}
