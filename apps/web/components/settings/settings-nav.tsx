"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconUser, IconPalette, IconCreditCard, IconShield } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";

const navItems = [
  {
    title: "Profile",
    href: "/dashboard/settings/profile",
    icon: IconUser,
    description: "Manage your profile information",
  },
  {
    title: "Preferences",
    href: "/dashboard/settings/preferences",
    icon: IconPalette,
    description: "Theme and display settings",
  },
  {
    title: "Subscription",
    href: "/dashboard/settings/subscriptions",
    icon: IconCreditCard,
    description: "Manage your subscription",
  },
  {
    title: "Security",
    href: "/dashboard/settings/security",
    icon: IconShield,
    description: "Security and authentication",
  },
];

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1">
      {navItems.map((item) => {
        const isActive = pathname === item.href;
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              isActive
                ? "bg-primary text-primary-foreground"
                : "hover:bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            <div className="flex-1">
              <div className="font-medium">{item.title}</div>
            </div>
          </Link>
        );
      })}
    </nav>
  );
}
