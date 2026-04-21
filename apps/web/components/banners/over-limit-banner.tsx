"use client";

import * as React from "react";
import Link from "next/link";
import { IconAlertTriangle, IconX } from "@tabler/icons-react";
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { useLocale } from "@/components/providers/locale-provider";
import type { OverLimitStatus } from "@/lib/utils/over-limit";
import { STORAGE_KEYS } from "@/lib/constants/storage-keys";

interface OverLimitBannerProps {
  overLimitStatus: OverLimitStatus;
}

const DISMISS_KEY = STORAGE_KEYS.OVER_LIMIT_BANNER_DISMISSED;

export function OverLimitBanner({ overLimitStatus }: OverLimitBannerProps) {
  const { t } = useLocale();
  const [dismissed, setDismissed] = React.useState(true); // Start hidden to avoid flash

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const wasDismissed = sessionStorage.getItem(DISMISS_KEY) === "true";
      setDismissed(wasDismissed);
    }
  }, []);

  if (!overLimitStatus.isOverAnyLimit || dismissed) {
    return null;
  }

  const categoryTranslations: Record<string, string> = {
    profiles: t("overLimit.banner.categoryProfiles"),
    documents: t("overLimit.banner.categoryDocuments"),
    imaging: t("overLimit.banner.categoryImaging"),
    voiceNotes: t("overLimit.banner.categoryVoiceNotes"),
    medications: t("overLimit.banner.categoryMedications"),
    caseStudies: t("overLimit.banner.categoryCaseStudies"),
    shares: t("overLimit.banner.categoryShares"),
    storage: t("overLimit.banner.categoryStorage"),
  };

  const categories = overLimitStatus.overLimitCategories
    .map((cat) => categoryTranslations[cat] ?? cat)
    .join(", ");

  const description = t("overLimit.banner.description")
    .replace("{count}", String(overLimitStatus.overLimitCategories.length))
    .replace("{categories}", categories);

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== "undefined") {
      sessionStorage.setItem(DISMISS_KEY, "true");
    }
  };

  return (
    <Alert className="mx-4 mt-2 border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-800">
      <IconAlertTriangle className="h-4 w-4 !text-amber-600 dark:!text-amber-400" />
      <AlertTitle className="flex items-center justify-between">
        <span>{t("overLimit.banner.title")}</span>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 -me-2 -mt-1 text-amber-700 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-200"
          onClick={handleDismiss}
        >
          <IconX className="h-3.5 w-3.5" />
        </Button>
      </AlertTitle>
      <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span>{description}</span>
        <Button
          asChild
          size="sm"
          className="bg-amber-600 hover:bg-amber-700 text-white dark:bg-amber-600 dark:hover:bg-amber-500 shrink-0"
        >
          <Link href="/dashboard/settings/billing/change-plan">
            {t("overLimit.banner.upgrade")}
          </Link>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
