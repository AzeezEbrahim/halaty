'use client';

import { useState } from 'react';
import { Separator } from '@workspace/ui/components/separator';
import { SidebarTrigger } from '@workspace/ui/components/sidebar';
import { ProfileSwitcher } from '@/components/profile-switcher';
import { ProfileForm } from '@/components/profile-form';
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
        <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mx-2 data-[orientation=vertical]:h-4"
          />
          <h1 className="text-base font-medium">{title}</h1>
          <div className="ml-auto flex items-center gap-2">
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
