'use client';

import { Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { Separator } from '@workspace/ui/components/separator';
import { SidebarTrigger } from '@workspace/ui/components/sidebar';
import { Button } from '@workspace/ui/components/button';
import { ProfileSwitcher } from '@/components/profile-switcher';
import { ThemeToggle } from '@/components/theme-toggle';
import { NotificationCenter } from '@/components/notification-center';
import { NavigationProgress } from '@/components/navigation-progress';
import { useSearch } from '@/components/providers/search-provider';
import { useLocale } from '@/components/providers/locale-provider';
import { IconSearch } from '@tabler/icons-react';
import type { Profile } from '@/lib/queries/profile';
import type { Notification } from '@/lib/queries/notifications';

interface DashboardHeaderProps {
  profiles: Profile[];
  activeProfile: Profile | null;
  canAddProfile: boolean;
  notifications?: Notification[];
  unreadNotificationCount?: number;
  userId: string;
}

export function DashboardHeader({
  profiles,
  activeProfile,
  canAddProfile,
  notifications = [],
  unreadNotificationCount = 0,
  userId,
}: DashboardHeaderProps) {
  const router = useRouter();
  const { openSearch } = useSearch();
  const { t } = useLocale();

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
        <SidebarTrigger className="-ms-1" />
        <Separator
          orientation="vertical"
          className="data-[orientation=vertical]:h-4"
        />

        {/* Search Trigger */}
        <Button
          id="tour-search-button"
          variant="outline"
          onClick={openSearch}
          className="relative flex-1 max-w-md justify-start text-muted-foreground font-normal h-9"
        >
          <IconSearch className="h-4 w-4 me-2 flex-shrink-0" />
          <span className="hidden sm:inline">{t('search.placeholder')}</span>
          <span className="sm:hidden">{t('search.searchShort')}</span>
          <kbd className="pointer-events-none ms-auto hidden h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 sm:flex">
            <span className="text-xs">⌘</span>K
          </kbd>
        </Button>

        <div className="ms-auto flex items-center gap-1 sm:gap-2">
          <NotificationCenter
            notifications={notifications}
            unreadCount={unreadNotificationCount}
            userId={userId}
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
