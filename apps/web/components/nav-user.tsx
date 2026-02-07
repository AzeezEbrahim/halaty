'use client';

import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import {
  IconCheck,
  IconCreditCard,
  IconDotsVertical,
  IconLanguage,
  IconLogout,
  IconMoon,
  IconSettings,
  IconSun,
} from '@tabler/icons-react';

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@workspace/ui/components/avatar';
import { Badge } from '@workspace/ui/components/badge';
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
import { signOut } from '@/lib/actions/auth';
import { useLocale } from '@/components/providers/locale-provider';
import { locales, localeNames } from '@/lib/i18n/config';
import { getAvatarUrl, getInitials } from '@/lib/utils/avatar';

export function NavUser({
  user,
}: {
  user: {
    name: string;
    email: string;
    avatar: string;
    plan: string;
  };
}) {
  const { isMobile } = useSidebar();
  const router = useRouter();
  const { t, locale, setLocale } = useLocale();
  const { resolvedTheme, setTheme } = useTheme();

  const getPlanLabel = (plan: string) => {
    const key = `plans.${plan}` as const;
    return t(key) || plan;
  };

  const getPlanVariant = (plan: string) => {
    if (plan === 'family') return 'default';
    if (plan === 'basic') return 'secondary';
    return 'outline';
  };

  const handleSignOut = async () => {
    await signOut();
  };

  // Use DiceBear Lorelei as fallback when no avatar is provided
  const avatarUrl = getAvatarUrl(user.avatar, user.email || user.name);
  const initials = getInitials(user.name.split(' ')[0] ?? user.name, user.name.split(' ')[1]);

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="h-8 w-8 rounded-lg">
                <AvatarImage src={avatarUrl} alt={user.name} />
                <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-start text-sm leading-tight">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium">{user.name}</span>
                  <Badge variant={getPlanVariant(user.plan)} className="text-xs">
                    {getPlanLabel(user.plan)}
                  </Badge>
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
              <div className="flex items-center gap-2 px-1 py-1.5 text-start text-sm">
                <Avatar className="h-8 w-8 rounded-lg">
                  <AvatarImage src={avatarUrl} alt={user.name} />
                  <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-start text-sm leading-tight">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{user.name}</span>
                    <Badge variant={getPlanVariant(user.plan)} className="text-xs">
                      {getPlanLabel(user.plan)}
                    </Badge>
                  </div>
                  <span className="text-muted-foreground truncate text-xs">
                    {user.email}
                  </span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/settings/profile">
                  <IconSettings />
                  {t("nav.settings")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/settings/billing">
                  <IconCreditCard />
                  {t("nav.billing")}
                </Link>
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
              <DropdownMenuItem
                onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              >
                {resolvedTheme === "dark" ? <IconSun /> : <IconMoon />}
                {resolvedTheme === "dark" ? t("nav.lightMode") : t("nav.darkMode")}
              </DropdownMenuItem>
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
  )
}
