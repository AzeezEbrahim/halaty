'use client';

import { useState } from 'react';
import { Separator } from '@workspace/ui/components/separator';
import { SidebarTrigger } from '@workspace/ui/components/sidebar';
import { Input } from '@workspace/ui/components/input';
import { Button } from '@workspace/ui/components/button';
import { ProfileSwitcher } from '@/components/profile-switcher';
import { ProfileForm } from '@/components/profile-form';
import { ThemeToggle } from '@/components/theme-toggle';
import { IconSearch, IconBell } from '@tabler/icons-react';
import type { Profile } from '@/lib/queries/profile';

interface DashboardHeaderProps {
  profiles: Profile[];
  activeProfile: Profile | null;
  canAddProfile: boolean;
  title?: string;
}

export function DashboardHeader({
  profiles,
  activeProfile,
  canAddProfile,
  title = 'Dashboard',
}: DashboardHeaderProps) {
  const [showAddProfile, setShowAddProfile] = useState(false);

  return (
    <>
      <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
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
            <Button variant="ghost" size="icon" className="relative">
              <IconBell className="h-5 w-5" />
              <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-red-600" />
            </Button>
            <ThemeToggle />
            <ProfileSwitcher
              profiles={profiles}
              activeProfile={activeProfile}
              canAddProfile={canAddProfile}
              onAddProfile={() => setShowAddProfile(true)}
            />
          </div>
        </div>
      </header>

      <ProfileForm
        open={showAddProfile}
        onOpenChange={setShowAddProfile}
        mode="create"
      />
    </>
  );
}
