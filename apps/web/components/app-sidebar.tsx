'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  IconActivity,
  IconAlertTriangle,
  IconCompass,
  IconRadioactive,
  IconDashboard,
  IconFolder,
  IconHelp,
  IconMessageChatbot,
  IconMicrophone,
  IconPill,
  IconPresentation,
  IconShare,
  IconUsers,
  IconShieldLock,
} from '@tabler/icons-react';
import { BrandLogo } from '@/components/brand-logo';

import { NavMain } from '@/components/nav-main';
import { NavSecondary } from '@/components/nav-secondary';
import { NavUser } from '@/components/nav-user';
import { useLocale } from '@/components/providers/locale-provider';
import { useOverLimit } from '@/components/providers/over-limit-provider';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys';
import type { Subscription } from '@/lib/queries/subscription';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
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
  subscription?: Subscription | null;
  isAdmin?: boolean;
}

export function AppSidebar({ user, subscription, isAdmin, ...props }: AppSidebarProps) {
  const { t } = useLocale();
  const { overLimitStatus } = useOverLimit();
  const { setOpen, isMobile } = useSidebar();

  React.useEffect(() => {
    if (isMobile && typeof document !== 'undefined' && document.cookie.indexOf('sidebar_state=') === -1) {
      setOpen(false);
    }
  }, [isMobile, setOpen]);

  const handleReplayTour = () => {
    if (isMobile) setOpen(false);
    localStorage.removeItem(STORAGE_KEYS.TOUR_COMPLETED);
    // Signal the dashboard-tour reader to bypass `onboarding_completed_at`
    // and re-show the welcome dialog. Session-scoped so it doesn't replay on
    // an unrelated future tab.
    sessionStorage.setItem(STORAGE_KEYS.TOUR_REPLAY_REQUEST, '1');
    if (window.location.pathname === '/dashboard') {
      window.location.reload();
    } else {
      window.location.href = '/dashboard';
    }
  };

  const navTop = [
    {
      title: t('nav.dashboard'),
      url: '/dashboard',
      icon: IconDashboard,
    },
  ];

  const navRecords = [
    { title: t('nav.documents'), url: '/dashboard/documents', icon: IconFolder, id: 'tour-nav-documents' },
    { title: t('nav.imaging'), url: '/dashboard/imaging', icon: IconRadioactive, id: 'tour-nav-imaging' },
    { title: t('nav.medications'), url: '/dashboard/medications', icon: IconPill, id: 'tour-nav-medications' },
    { title: t('nav.voiceNotes'), url: '/dashboard/voice-notes', icon: IconMicrophone, id: 'tour-nav-voice-notes' },
  ];

  const navMiddle = [
    { title: t('nav.caseStudies'), url: '/dashboard/case-studies', icon: IconPresentation, id: 'tour-nav-case-studies' },
    { title: t('nav.shares'), url: '/dashboard/shares', icon: IconShare, id: 'tour-nav-shares' },
    { title: t('nav.family'), url: '/dashboard/family', icon: IconUsers },
  ];

  const navAI = [
    { title: t('nav.healthInsights'), url: '/dashboard/health-data', icon: IconActivity, id: 'tour-nav-health-insights' },
    { title: t('nav.aiAssistant'), url: '/dashboard/ai-assistant', icon: IconMessageChatbot },
    ...(isAdmin ? [{ title: 'Admin', url: '/dashboard/admin', icon: IconShieldLock }] : []),
  ];

  const navSecondary = [
    {
      title: t('nav.help'),
      url: '/contact',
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
                <BrandLogo height={28} className="group-data-[collapsible=icon]:!hidden" />
                {/* Favicon icon - shown only when collapsed */}
                <img
                  src="/favicon.svg"
                  alt="Halaty"
                  className="hidden group-data-[collapsible=icon]:!block h-8 w-8 invert dark:invert-0"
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
        <NavMain items={navAI} label={t('nav.aiSection')} groupId="tour-nav-ai-section" />
        <NavSecondary items={navSecondary} className="mt-auto" />
        <SidebarMenu className="px-2 pb-1">
          <SidebarMenuItem>
            <SidebarMenuButton tooltip={t('nav.takeTour')} onClick={handleReplayTour}>
              <IconCompass />
              <span>{t('nav.takeTour')}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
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
        <NavUser user={user} subscription={subscription} />
      </SidebarFooter>
    </Sidebar>
  );
}
