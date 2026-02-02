"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconUser, IconCreditCard, IconChartBar, IconShield } from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";

const navItems = [
  {
    title: "Profile",
    href: "/dashboard/settings/profile",
    icon: IconUser,
  },
  {
    title: "Billing",
    href: "/dashboard/settings/billing",
    icon: IconCreditCard,
  },
  {
    title: "Usage",
    href: "/dashboard/settings/usage",
    icon: IconChartBar,
  },
  {
    title: "Security",
    href: "/dashboard/settings/security",
    icon: IconShield,
  },
];

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <div className="flex items-center gap-1 border-b pb-2">
      {navItems.map((item) => {
        const isActive = pathname === item.href;
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
            {item.title}
          </Link>
        );
      })}
    </div>
  );
}
