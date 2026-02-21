'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  IconActivity,
  IconAlertTriangle,
  IconCamera,
  IconDashboard,
  IconFolder,
  IconHelp,
  IconMessageChatbot,
  IconMicrophone,
  IconPill,
  IconPresentation,
  IconShare,
  IconUsers,
} from '@tabler/icons-react';
import { BrandLogo } from '@/components/brand-logo';

import { NavMain } from '@/components/nav-main';
import { NavSecondary } from '@/components/nav-secondary';
import { NavUser } from '@/components/nav-user';
import { useLocale } from '@/components/providers/locale-provider';
import { useOverLimit } from '@/components/providers/over-limit-provider';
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
  profileCompletion: number;
  avatarColor?: string;
  isFamilyMember?: boolean;
}

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  user: AppSidebarUser;
}

export function AppSidebar({ user, ...props }: AppSidebarProps) {
  const { t } = useLocale();
  const { overLimitStatus } = useOverLimit();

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
                {/* Full logo - hidden when collapsed */}
                <BrandLogo height={28} className="group-data-[collapsible=icon]:hidden" />
                {/* Favicon icon - shown only when collapsed */}
                <img
                  src="/favicon.svg"
                  alt="Halaty"
                  className="hidden group-data-[collapsible=icon]:dark:block h-6 w-6"
                />
                <img
                  src="/favicon.svg"
                  alt="Halaty"
                  className="hidden group-data-[collapsible=icon]:block dark:!hidden h-6 w-6 invert"
                />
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
        {overLimitStatus?.isOverAnyLimit && (
          <Link
            href="/dashboard/settings/usage"
            className="mx-2 mb-1 flex items-center gap-2 rounded-md border border-amber-500/50 bg-amber-50 px-3 py-2 text-xs text-amber-900 transition-colors hover:bg-amber-100 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-800 dark:hover:bg-amber-950/50 group-data-[collapsible=icon]:hidden"
          >
            <IconAlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="flex flex-col min-w-0">
              <span className="font-medium truncate">{t("overLimit.sidebar.title")}</span>
              <span className="text-amber-700/70 dark:text-amber-300/70">{t("overLimit.sidebar.viewUsage")}</span>
            </div>
          </Link>
        )}
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  );
}
