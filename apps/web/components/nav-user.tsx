'use client';

import * as React from "react";
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  IconCheck,
  IconCrown,
  IconDotsVertical,
  IconLanguage,
  IconLogout,
  IconSettings,
} from '@tabler/icons-react';

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@workspace/ui/components/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@workspace/ui/components/dropdown-menu';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@workspace/ui/components/sidebar';
import posthog from 'posthog-js';
import { signOut } from '@/lib/actions/auth';
import { useLocale } from '@/components/providers/locale-provider';
import { locales, localeNames } from '@/lib/i18n/config';
import { getAvatarUrl, getInitials } from '@/lib/utils/avatar';
import { PlanSelectionModal } from '@/components/billing/plan-selection-modal';
import type { Subscription } from '@/lib/queries/subscription';

function AvatarWithProgress({
  src,
  alt,
  initials,
  percentage,
  color,
}: {
  src: string;
  alt: string;
  initials: string;
  percentage: number;
  color?: string;
}) {
  const isComplete = percentage >= 100;
  const showRing = !isComplete || !!color;
  // SVG circle params for a 48x48 container (size-12)
  const size = 48;
  const strokeWidth = 2.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = isComplete ? 0 : circumference - (percentage / 100) * circumference;

  return (
    <div className="relative size-12 shrink-0">
      {showRing && (
        <svg
          className="absolute inset-0 -rotate-90"
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
        >
          {/* Background track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-muted-foreground/20"
          />
          {/* Progress arc or full color ring */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color || "currentColor"}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className={color ? "transition-all duration-300" : "text-amber-500 transition-all duration-300"}
          />
        </svg>
      )}
      <Avatar className="size-11 rounded-full absolute top-0.5 start-0.5">
        <AvatarImage src={src} alt={alt} />
        <AvatarFallback className="rounded-full">{initials}</AvatarFallback>
      </Avatar>
    </div>
  );
}

export function NavUser({
  user,
  subscription,
}: {
  user: {
    name: string;
    email: string;
    avatar: string;
    plan: string;
    profileCompletion: number;
    avatarColor?: string;
    isFamilyMember?: boolean;
  };
  subscription?: Subscription | null;
}) {
  const { isMobile } = useSidebar();
  const router = useRouter();
  const { t, locale, setLocale } = useLocale();
  const [planModalOpen, setPlanModalOpen] = React.useState(false);

  const getPlanLabel = (plan: string) => {
    const key = `plans.${plan}` as const;
    return t(key) || plan;
  };

  const getPlanBadgeClass = (plan: string) => {
    switch (plan) {
      case 'family':
        return 'bg-gradient-to-r from-violet-500/15 to-purple-500/15 text-violet-700 dark:text-violet-300 border-violet-300/40 dark:border-violet-500/30';
      case 'basic':
        return 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-300/40 dark:border-sky-500/30';
      default: // free
        return 'bg-muted/50 text-muted-foreground border-border/50';
    }
  };

  const handleSignOut = async () => {
    posthog.reset();
    await signOut();
  };

  // Use DiceBear Lorelei as fallback when no avatar is provided
  const avatarUrl = getAvatarUrl(user.avatar, user.email || user.name);
  const initials = getInitials(user.name.split(' ')[0] ?? user.name, user.name.split(' ')[1]);
  const isProfileComplete = user.profileCompletion >= 100;

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          {/* "Complete your profile" link above the user button */}
          {!isProfileComplete && (
            <Link
              id="tour-profile-completion"
              href="/dashboard/settings/profile"
              className="flex items-center justify-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 hover:underline mb-1 px-2 group-data-[collapsible=icon]:hidden"
            >
              {t("profileCompletion.completeYourProfile")}
            </Link>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                {/* Full avatar with progress ring - hidden when collapsed */}
                <div className="group-data-[collapsible=icon]:hidden">
                  <AvatarWithProgress
                    src={avatarUrl}
                    alt={user.name}
                    initials={initials}
                    percentage={user.profileCompletion}
                    color={user.isFamilyMember ? user.avatarColor : undefined}
                  />
                </div>
                {/* Small avatar - shown only when collapsed */}
                <Avatar className="h-8 w-8 rounded-full shrink-0 hidden group-data-[collapsible=icon]:block">
                  <AvatarImage src={avatarUrl} alt={user.name} />
                  <AvatarFallback className="rounded-full text-xs">{initials}</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-start text-sm leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-medium">{user.name}</span>
                    <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium leading-none ${getPlanBadgeClass(user.plan)}`}>
                      {getPlanLabel(user.plan)}
                    </span>
                  </div>
                  <span className="text-muted-foreground truncate text-xs">
                    {user.email}
                  </span>
                </div>
                <IconDotsVertical className="ms-auto size-4" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
              side={isMobile ? "bottom" : "right"}
              align="end"
              sideOffset={4}
            >
              <DropdownMenuLabel className="p-0 font-normal">
                <Link
                  href="/dashboard/settings/profile"
                  className="flex items-center gap-2 px-1 py-1.5 text-start text-sm rounded-sm hover:bg-accent transition-colors"
                >
                  <Avatar className="h-10 w-10 rounded-full" style={user.isFamilyMember && user.avatarColor ? { boxShadow: `0 0 0 2px ${user.avatarColor}` } : undefined}>
                    <AvatarImage src={avatarUrl} alt={user.name} />
                    <AvatarFallback className="rounded-full">{initials}</AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-start text-sm leading-tight">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{user.name}</span>
                      <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium leading-none ${getPlanBadgeClass(user.plan)}`}>
                        {getPlanLabel(user.plan)}
                      </span>
                    </div>
                    <span className="text-muted-foreground truncate text-xs">
                      {user.email}
                    </span>
                  </div>
                </Link>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/settings/profile">
                    <IconSettings />
                    {t("nav.settings")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    router.push("/dashboard/settings/billing?openPlanModal=true");
                  }}
                >
                  <IconCrown />
                  {user.plan === "free" ? t("nav.upgradePlan") : t("nav.adjustPlan")}
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <IconLanguage />
                    {t("nav.language")}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {locales.map((loc) => (
                      <DropdownMenuItem
                        key={loc}
                        onClick={() => {
                          setLocale(loc);
                          router.refresh();
                        }}
                      >
                        <span className={loc === "ar" ? "font-arabic" : undefined}>
                          {localeNames[loc]}
                        </span>
                        {locale === loc && (
                          <IconCheck className="ms-auto h-4 w-4 text-primary" />
                        )}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSignOut}>
                <IconLogout />
                {t("nav.signOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <PlanSelectionModal
        open={planModalOpen}
        onOpenChange={setPlanModalOpen}
        subscription={subscription ?? null}
        userEmail={user.email}
      />
    </>
  );
}