"use client";

import Link from "next/link";
import { IconAlertTriangle } from "@tabler/icons-react";
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { useLocale } from "@/components/providers/locale-provider";

interface InlineLimitBannerProps {
  title: string;
  description: string;
  showUpgrade?: boolean;
}

export function InlineLimitBanner({ title, description, showUpgrade = true }: InlineLimitBannerProps) {
  const { t } = useLocale();

  return (
    <Alert className="border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-800">
      <IconAlertTriangle className="h-4 w-4 !text-amber-600 dark:!text-amber-400" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span>{description}</span>
        {showUpgrade && (
          <Button
            asChild
            size="sm"
            variant="outline"
            className="border-amber-500 text-amber-700 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-300 dark:hover:bg-amber-950 shrink-0"
          >
            <Link href="/dashboard/settings/billing/change-plan">
              {t("overLimit.banner.upgrade")}
            </Link>
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
