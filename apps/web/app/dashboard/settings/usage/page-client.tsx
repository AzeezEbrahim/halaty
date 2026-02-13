"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Progress } from "@workspace/ui/components/progress";
import {
  IconSparkles,
  IconCloud,
  IconFiles,
  IconFolders,
  IconShare,
  IconUsers,
} from "@tabler/icons-react";
import type { Subscription } from "@/lib/queries/subscription";
import type { StorageUsage, AiCredits } from "@/lib/queries/usage";
import type { LimitCheckResult } from "@/lib/queries/limits";
import { useLocale } from "@/components/providers/locale-provider";

interface UsageSummary {
  records: LimitCheckResult;
  caseStudies: LimitCheckResult;
  shares: LimitCheckResult;
  profiles: LimitCheckResult;
}

interface UsagePageClientProps {
  subscription: Subscription | null;
  storageUsage: StorageUsage | null;
  aiCredits: AiCredits | null;
  usageSummary: UsageSummary | null;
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

function UsageCard({
  icon,
  title,
  description,
  current,
  max,
  label,
  remaining,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  current: number;
  max: number;
  label: string;
  remaining: string;
}) {
  const percentage = max > 0 ? Math.min((current / max) * 100, 100) : 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          {icon}
          <CardTitle>{title}</CardTitle>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">{label}</span>
            <span className="text-muted-foreground">{remaining}</span>
          </div>
          <Progress value={percentage} className="h-2" />
        </div>
      </CardContent>
    </Card>
  );
}


export function UsagePageClient({
  subscription,
  storageUsage,
  aiCredits,
  usageSummary,
}: UsagePageClientProps) {
  const { t, locale } = useLocale();

  // AI Credits calculation - fix: when no record exists, show 0 used (not max used)
  const hasCreditsRecord = aiCredits !== null;
  const creditsTotal = aiCredits?.credits_monthly_allocation ?? 5;
  const creditsRemaining = hasCreditsRecord ? (aiCredits.credits_remaining ?? 0) : creditsTotal;
  const creditsUsed = creditsTotal - creditsRemaining;
  const creditsPercentage = creditsTotal > 0 ? Math.min((creditsUsed / creditsTotal) * 100, 100) : 0;
  const creditsResetDate = aiCredits?.period_end;

  // Storage calculation
  const maxStorageBytes = Number(subscription?.max_storage_bytes ?? 104857600); // 100MB default
  const usedStorageBytes = Number(storageUsage?.total_bytes ?? 0);
  const storagePercentage = maxStorageBytes > 0 ? Math.min((usedStorageBytes / maxStorageBytes) * 100, 100) : 0;
  const storageRemaining = Math.max(maxStorageBytes - usedStorageBytes, 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{t("settings.usagePage.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t("settings.usagePage.subtitle")}
        </p>
      </div>

      {/* AI Credits + Storage side by side */}
      <div className="grid gap-4 sm:grid-cols-2">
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
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">
                  {creditsUsed} {t("settings.usagePage.of")} {creditsTotal} {t("settings.usagePage.used")}
                </span>
                <span className="text-muted-foreground">
                  {creditsRemaining} {t("settings.usagePage.remaining")}
                </span>
              </div>
              <Progress value={creditsPercentage} className="h-2" />
            </div>
            {creditsResetDate && (
              <p className="text-xs text-muted-foreground">
                {t("settings.usagePage.resetsOn").replace("{date}", formatDate(creditsResetDate, locale))}
              </p>
            )}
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

      {/* Plan Limits */}
      {usageSummary && (
        <div className="grid gap-4 sm:grid-cols-2">
          <UsageCard
            icon={<IconFiles className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.records")}
            description={t("settings.usagePage.recordsDesc")}
            current={usageSummary.records.current}
            max={usageSummary.records.max}
            label={`${usageSummary.records.current} ${t("settings.usagePage.of")} ${usageSummary.records.max} ${t("settings.usagePage.used")}`}
            remaining={`${Math.max(usageSummary.records.max - usageSummary.records.current, 0)} ${t("settings.usagePage.remaining")}`}
          />
          <UsageCard
            icon={<IconFolders className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.caseStudies")}
            description={t("settings.usagePage.caseStudiesDesc")}
            current={usageSummary.caseStudies.current}
            max={usageSummary.caseStudies.max}
            label={`${usageSummary.caseStudies.current} ${t("settings.usagePage.of")} ${usageSummary.caseStudies.max} ${t("settings.usagePage.used")}`}
            remaining={`${Math.max(usageSummary.caseStudies.max - usageSummary.caseStudies.current, 0)} ${t("settings.usagePage.remaining")}`}
          />
          <UsageCard
            icon={<IconShare className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.shares")}
            description={t("settings.usagePage.sharesDesc")}
            current={usageSummary.shares.current}
            max={usageSummary.shares.max}
            label={`${usageSummary.shares.current} ${t("settings.usagePage.of")} ${usageSummary.shares.max} ${t("settings.usagePage.used")}`}
            remaining={`${Math.max(usageSummary.shares.max - usageSummary.shares.current, 0)} ${t("settings.usagePage.remaining")}`}
          />
          <UsageCard
            icon={<IconUsers className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.profiles")}
            description={t("settings.usagePage.profilesDesc")}
            current={usageSummary.profiles.current}
            max={usageSummary.profiles.max}
            label={`${usageSummary.profiles.current} ${t("settings.usagePage.of")} ${usageSummary.profiles.max} ${t("settings.usagePage.used")}`}
            remaining={`${Math.max(usageSummary.profiles.max - usageSummary.profiles.current, 0)} ${t("settings.usagePage.remaining")}`}
          />
        </div>
      )}

    </div>
  );
}
