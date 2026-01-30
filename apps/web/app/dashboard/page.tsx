import { redirect } from 'next/navigation';
import { AppSidebar } from '@/components/app-sidebar';
import { DashboardHeader } from '@/components/dashboard-header';
import {
  SidebarInset,
  SidebarProvider,
} from '@workspace/ui/components/sidebar';
import { getCurrentUser, checkProfileLimit } from '@/lib/queries/user';
import { getProfiles } from '@/lib/queries/profile';

export default async function DashboardPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect('/login');
  }

  const { user, activeProfile } = currentUser;

  // Fetch all profiles and check if user can add more
  const [profiles, canAddProfile] = await Promise.all([
    getProfiles(user.id),
    checkProfileLimit(user.id),
  ]);

  // Build user data for sidebar
  const profileName = activeProfile
    ? `${activeProfile.first_name}${activeProfile.last_name ? ` ${activeProfile.last_name}` : ''}`.trim()
    : null;

  const emailUsername = user.email.split('@')[0] ?? 'User';

  const sidebarUser = {
    name: profileName || emailUsername,
    email: user.email,
    avatar: activeProfile?.avatar_url ?? '',
  };

  return (
    <SidebarProvider
      style={
        {
          '--sidebar-width': 'calc(var(--spacing) * 72)',
          '--header-height': 'calc(var(--spacing) * 12)',
        } as React.CSSProperties
      }
    >
      <AppSidebar variant="inset" user={sidebarUser} />
      <SidebarInset>
        <DashboardHeader
          profiles={profiles}
          activeProfile={activeProfile}
          canAddProfile={canAddProfile}
        />
        <div className="flex flex-1 flex-col p-4 lg:p-6">
          <h1 className="text-2xl font-semibold">
            Welcome{profileName ? `, ${profileName}` : ''}!
          </h1>
          <p className="text-muted-foreground">
            Manage your health records securely in one place.
          </p>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
