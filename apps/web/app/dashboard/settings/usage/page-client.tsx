"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Progress } from "@workspace/ui/components/progress";
import { IconSparkles, IconCloud } from "@tabler/icons-react";
import type { Subscription } from "@/lib/queries/subscription";
import type { StorageUsage, AiCredits } from "@/lib/queries/usage";
import { useLocale } from "@/components/providers/locale-provider";

interface UsagePageClientProps {
  subscription: Subscription | null;
  storageUsage: StorageUsage | null;
  aiCredits: AiCredits | null;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function formatDate(date: Date | string | null | undefined, locale: string = "en"): string {
  if (!date) return "N/A";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function UsagePageClient({
  subscription,
  storageUsage,
  aiCredits,
}: UsagePageClientProps) {
  const { t, locale } = useLocale();
  // AI Credits calculation
  const creditsRemaining = aiCredits?.credits_remaining ?? 0;
  const creditsTotal = aiCredits?.credits_monthly_allocation ?? 5;
  const creditsUsed = creditsTotal - creditsRemaining;
  const creditsPercentage = Math.min((creditsUsed / creditsTotal) * 100, 100);
  const creditsResetDate = aiCredits?.period_end;

  // Storage calculation
  const maxStorageBytes = subscription?.max_storage_bytes ?? 104857600; // 100MB default
  const usedStorageBytes = Number(storageUsage?.total_bytes ?? 0);
  const storagePercentage = Math.min((usedStorageBytes / maxStorageBytes) * 100, 100);
  const storageRemaining = maxStorageBytes - usedStorageBytes;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{t("settings.usagePage.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t("settings.usagePage.subtitle")}
        </p>
      </div>

      {/* AI Credits */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <IconSparkles className="h-5 w-5 text-primary" />
            <CardTitle>{t("settings.usagePage.aiCredits")}</CardTitle>
          </div>
          <CardDescription>
            {t("settings.usagePage.aiCreditsDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">{creditsUsed} {t("settings.usagePage.of")} {creditsTotal} {t("settings.usagePage.used")}</span>
              <span className="text-muted-foreground">
                {creditsRemaining} {t("settings.usagePage.remaining")}
              </span>
            </div>
            <Progress value={creditsPercentage} className="h-2" />
          </div>
          <p className="text-sm text-muted-foreground">
            {t("settings.usagePage.resetsOn").replace("{date}", formatDate(creditsResetDate, locale))}
          </p>
        </CardContent>
      </Card>

      {/* Storage */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <IconCloud className="h-5 w-5 text-primary" />
            <CardTitle>{t("settings.usagePage.storage")}</CardTitle>
          </div>
          <CardDescription>
            {t("settings.usagePage.storageDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">
                {formatBytes(usedStorageBytes)} {t("settings.usagePage.of")} {formatBytes(maxStorageBytes)} {t("settings.usagePage.used")}
              </span>
              <span className="text-muted-foreground">
                {formatBytes(storageRemaining)} {t("settings.usagePage.remaining")}
              </span>
            </div>
            <Progress value={storagePercentage} className="h-2" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
