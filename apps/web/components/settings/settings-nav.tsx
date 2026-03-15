"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconUser, IconCreditCard, IconChartBar, IconShield } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";

export function SettingsNav() {
  const pathname = usePathname();
  const { t } = useLocale();

  const navItems = [
    {
      title: t("settings.profile"),
      href: "/dashboard/settings/profile",
      icon: IconUser,
    },
    {
      title: t("settings.billing"),
      href: "/dashboard/settings/billing",
      icon: IconCreditCard,
    },
    {
      title: t("settings.usage"),
      href: "/dashboard/settings/usage",
      icon: IconChartBar,
    },
    {
      title: t("settings.security"),
      href: "/dashboard/settings/security",
      icon: IconShield,
    },
  ];

  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col pb-2 lg:pb-0">
      {navItems.map((item) => {
        const isActive = pathname === item.href;
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-2 lg:gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 lg:shrink",
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {item.title}
          </Link>
        );
      })}
    </nav>
  );
}