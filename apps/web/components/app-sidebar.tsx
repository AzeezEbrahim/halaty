'use client';

import * as React from 'react';
import {
  IconCamera,
  IconDashboard,
  IconFileDescription,
  IconFolder,
  IconHelp,
  IconInnerShadowTop,
  IconPill,
  IconPresentation,
  IconShare,
  IconUsers,
} from '@tabler/icons-react';

import { NavMain } from '@/components/nav-main';
import { NavSecondary } from '@/components/nav-secondary';
import { NavUser } from '@/components/nav-user';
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

const navMain = [
  {
    title: 'Dashboard',
    url: '/dashboard',
    icon: IconDashboard,
  },
  {
    title: 'My Records',
    icon: IconFolder,
    items: [
      { title: 'Documents', url: '/dashboard/documents' },
      { title: 'Imaging', url: '/dashboard/imaging' },
    ],
  },
  {
    title: 'Case Studies',
    url: '/dashboard/case-studies',
    icon: IconPresentation,
  },
  {
    title: 'Medications',
    url: '/dashboard/medications',
    icon: IconPill,
  },
  {
    title: 'Shares',
    url: '/dashboard/shares',
    icon: IconShare,
  },
  {
    title: 'Family',
    url: '/dashboard/family',
    icon: IconUsers,
  },
];

const navSecondary = [
  {
    title: 'Get Help',
    url: '#',
    icon: IconHelp,
  },
];

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  user: AppSidebarUser;
}

export function AppSidebar({ user, ...props }: AppSidebarProps) {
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
              <a href="/dashboard">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <IconInnerShadowTop className="size-5" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate text-base font-semibold">Halaty</span>
                </div>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMain} />
        <NavSecondary items={navSecondary} className="mt-auto" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
    </Sidebar>
  );
}
