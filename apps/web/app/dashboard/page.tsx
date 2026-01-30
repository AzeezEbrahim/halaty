import { redirect } from 'next/navigation';
import { AppSidebar } from '@/components/app-sidebar';
import { ChartAreaInteractive } from '@/components/chart-area-interactive';
import { DataTable } from '@/components/data-table';
import { SectionCards } from '@/components/section-cards';
import { DashboardHeader } from '@/components/dashboard-header';
import {
  SidebarInset,
  SidebarProvider,
} from '@workspace/ui/components/sidebar';
import { getCurrentUser, checkProfileLimit } from '@/lib/queries/user';
import { getProfiles } from '@/lib/queries/profile';

import data from './data.json';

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
        <div className="flex flex-1 flex-col">
          <div className="@container/main flex flex-1 flex-col gap-2">
            <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
              <SectionCards />
              <div className="px-4 lg:px-6">
                <ChartAreaInteractive />
              </div>
              <DataTable data={data} />
            </div>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
