"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@workspace/ui/lib/utils";
import { Card, CardContent } from "@workspace/ui/components/card";

interface QuickActionCardProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  href?: string;
  onClick?: () => void;
  variant?: "default" | "primary" | "success" | "warning";
  className?: string;
}

const variantStyles = {
  default: "hover:bg-muted/50",
  primary: "bg-primary/5 hover:bg-primary/10 border-primary/20",
  success: "bg-green-500/5 hover:bg-green-500/10 border-green-500/20",
  warning: "bg-amber-500/5 hover:bg-amber-500/10 border-amber-500/20",
};

const iconVariantStyles = {
  default: "bg-muted text-muted-foreground",
  primary: "bg-primary/10 text-primary",
  success: "bg-green-500/10 text-green-600 dark:text-green-400",
  warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
};

export function QuickActionCard({
  title,
  description,
  icon,
  href,
  onClick,
  variant = "default",
  className,
}: QuickActionCardProps) {
  const content = (
    <Card
      className={cn(
        "cursor-pointer transition-colors",
        variantStyles[variant],
        className
      )}
    >
      <CardContent className="flex items-center gap-4 p-4">
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-lg",
            iconVariantStyles[variant]
          )}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-medium truncate">{title}</h3>
          <p className="text-sm text-muted-foreground truncate">{description}</p>
        </div>
      </CardContent>
    </Card>
  );

  if (href) {
    return <Link href={href}>{content}</Link>;
  }

  return (
    <button type="button" onClick={onClick} className="w-full text-left">
      {content}
    </button>
  );
}
