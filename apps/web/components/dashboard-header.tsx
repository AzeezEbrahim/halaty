'use client';

import { Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { Separator } from '@workspace/ui/components/separator';
import { SidebarTrigger } from '@workspace/ui/components/sidebar';
import { Input } from '@workspace/ui/components/input';
import { ProfileSwitcher } from '@/components/profile-switcher';
import { ThemeToggle } from '@/components/theme-toggle';
import { NotificationCenter } from '@/components/notification-center';
import { NavigationProgress } from '@/components/navigation-progress';
import { IconSearch } from '@tabler/icons-react';
import type { Profile } from '@/lib/queries/profile';
import type { Notification } from '@/lib/queries/notifications';

interface DashboardHeaderProps {
  profiles: Profile[];
  activeProfile: Profile | null;
  canAddProfile: boolean;
  notifications?: Notification[];
  unreadNotificationCount?: number;
}

export function DashboardHeader({
  profiles,
  activeProfile,
  canAddProfile,
  notifications = [],
  unreadNotificationCount = 0,
}: DashboardHeaderProps) {
  const router = useRouter();

  // Show color indicator for family members (not self)
  const showProfileIndicator = activeProfile && activeProfile.relationship !== 'self';
  const profileColor = activeProfile?.avatar_color ?? '#3b82f6';

  const handleAddProfile = () => {
    // Redirect to family page with query param to open add dialog
    router.push('/dashboard/family?add=true');
  };

  return (
    <header
      className="relative sticky top-0 z-50 flex h-(--header-height) shrink-0 items-center gap-2 border-b bg-background transition-[width,height,border-color,background-color] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)"
      style={showProfileIndicator ? {
        borderBottomWidth: '2px',
        borderBottomColor: profileColor,
        backgroundColor: `${profileColor}05`,
      } : undefined}
    >
      <div className="flex w-full items-center gap-4 px-4 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="data-[orientation=vertical]:h-4"
        />

        {/* Search Bar */}
        <div className="relative flex-1 max-w-md">
          <IconSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search records, notes..."
            className="pl-9 w-full"
          />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <NotificationCenter
            notifications={notifications}
            unreadCount={unreadNotificationCount}
          />
          <ThemeToggle />
          <ProfileSwitcher
            profiles={profiles}
            activeProfile={activeProfile}
            canAddProfile={canAddProfile}
            onAddProfile={handleAddProfile}
          />
        </div>
      </div>
      <Suspense fallback={null}>
        <NavigationProgress />
      </Suspense>
    </header>
  );
}
