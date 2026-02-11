'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  IconActivity,
  IconCamera,
  IconDashboard,
  IconFolder,
  IconHelp,
  IconInnerShadowTop,
  IconMessageChatbot,
  IconMicrophone,
  IconPill,
  IconPresentation,
  IconShare,
  IconUsers,
} from '@tabler/icons-react';

import { NavMain } from '@/components/nav-main';
import { NavSecondary } from '@/components/nav-secondary';
import { NavUser } from '@/components/nav-user';
import { useLocale } from '@/components/providers/locale-provider';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@workspace/ui/components/sidebar';

export interface AppSidebarUser {
  name: string;
  email: string;
  avatar: string;
  plan: string;
}

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  user: AppSidebarUser;
}

export function AppSidebar({ user, ...props }: AppSidebarProps) {
  const { t } = useLocale();

  const navTop = [
    {
      title: t('nav.dashboard'),
      url: '/dashboard',
      icon: IconDashboard,
    },
  ];

  const navRecords = [
    { title: t('nav.documents'), url: '/dashboard/documents', icon: IconFolder },
    { title: t('nav.imaging'), url: '/dashboard/imaging', icon: IconCamera },
    { title: t('nav.medications'), url: '/dashboard/medications', icon: IconPill },
    { title: t('nav.voiceNotes'), url: '/dashboard/voice-notes', icon: IconMicrophone },
  ];

  const navMiddle = [
    { title: t('nav.caseStudies'), url: '/dashboard/case-studies', icon: IconPresentation },
    { title: t('nav.shares'), url: '/dashboard/shares', icon: IconShare },
    { title: t('nav.family'), url: '/dashboard/family', icon: IconUsers },
  ];

  const navAI = [
    { title: t('nav.healthInsights'), url: '/dashboard/health-data', icon: IconActivity },
    { title: t('nav.aiAssistant'), url: '/dashboard/ai-assistant', icon: IconMessageChatbot },
  ];

  const navSecondary = [
    {
      title: t('nav.help'),
      url: '#',
      icon: IconHelp,
    },
  ];

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              size="lg"
              className="data-[slot=sidebar-menu-button]:!p-1.5"
            >
              <Link href="/dashboard">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <IconInnerShadowTop className="size-5" />
                </div>
                <div className="grid flex-1 text-start text-sm leading-tight">
                  <span className="truncate text-base font-semibold">Halaty</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navTop} />
        <NavMain items={navRecords} label={t('nav.records')} />
        <NavMain items={navMiddle} />
        <NavMain items={navAI} label={t('nav.aiSection')} />
        <NavSecondary items={navSecondary} className="mt-auto" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  );
}
