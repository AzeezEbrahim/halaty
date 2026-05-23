"use client";

import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Progress } from "@workspace/ui/components/progress";
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import {
  IconSparkles,
  IconCloud,
  IconFile,
  IconDeviceDesktopAnalytics,
  IconMicrophone,
  IconPill,
  IconFolders,
  IconShare,
  IconUsers,
  IconAlertTriangle,
} from "@tabler/icons-react";
import type { Subscription } from "@/lib/queries/subscription";
import type { StorageUsage, AiCredits } from "@/lib/queries/usage";
import type { LimitCheckResult } from "@/lib/queries/limits";
import { useLocale } from "@/components/providers/locale-provider";
import { useOverLimit } from "@/components/providers/over-limit-provider";

interface UsageSummary {
  documents: LimitCheckResult;
  imaging: LimitCheckResult;
  voiceNotes: LimitCheckResult;
  medications: LimitCheckResult;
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
  return d.toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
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
  isOver,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  current: number;
  max: number;
  label: string;
  remaining: string;
  isOver: boolean;
}) {
  const percentage = max > 0 ? Math.min((current / max) * 100, 100) : 0;

  return (
    <Card className={isOver ? "border-amber-500/50 dark:border-amber-800" : undefined}>
      <CardHeader>
        <div className="flex items-center gap-2">
          {icon}
          <CardTitle>{title}</CardTitle>
          {isOver && <IconAlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className={`font-medium ${isOver ? "text-amber-700 dark:text-amber-300" : ""}`}>{label}</span>
            <span className={isOver ? "text-amber-600 dark:text-amber-400 font-medium" : "text-muted-foreground"}>{remaining}</span>
          </div>
          <Progress
            value={percentage}
            className={`h-2 ${isOver ? "[&>div]:bg-amber-500 dark:[&>div]:bg-amber-600" : ""}`}
          />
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
  const { overLimitStatus } = useOverLimit();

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
  const isStorageOver = usedStorageBytes > maxStorageBytes;

  // Helper to build remaining/over-limit label
  function getRemainingLabel(current: number, max: number): string {
    if (current > max) {
      return t("overLimit.usage.overLimitLabel").replace("{count}", String(current - max));
    }
    return `${Math.max(max - current, 0)} ${t("settings.usagePage.remaining")}`;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{t("settings.usagePage.title")}</h2>
        <p className="text-sm text-muted-foreground mt-1">
          {t("settings.usagePage.subtitle")}
        </p>
      </div>

      {/* Over-limit summary alert */}
      {overLimitStatus?.isOverAnyLimit && (
        <Alert className="border-amber-500/50 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-800">
          <IconAlertTriangle className="h-4 w-4 !text-amber-600 dark:!text-amber-400" />
          <AlertTitle>{t("overLimit.banner.title")}</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {t("overLimit.usage.overLimitSummary").replace("{count}", String(overLimitStatus.overLimitCategories.length))}
            </span>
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
      )}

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
            <div className="flex gap-3 text-xs text-muted-foreground">
              <span>{t("settings.usagePage.extractionCost")}</span>
              <span>{t("settings.usagePage.chatCost")}</span>
            </div>
            {creditsResetDate && subscription?.tier !== "free" && (
              <p className="text-xs text-muted-foreground">
                {t("settings.usagePage.resetsOn").replace("{date}", formatDate(creditsResetDate, locale))}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Storage */}
        <Card className={isStorageOver ? "border-amber-500/50 dark:border-amber-800" : undefined}>
          <CardHeader>
            <div className="flex items-center gap-2">
              <IconCloud className="h-5 w-5 text-primary" />
              <CardTitle>{t("settings.usagePage.storage")}</CardTitle>
              {isStorageOver && <IconAlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
            </div>
            <CardDescription>
              {t("settings.usagePage.storageDesc")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className={`font-medium ${isStorageOver ? "text-amber-700 dark:text-amber-300" : ""}`}>
                  {formatBytes(usedStorageBytes)} {t("settings.usagePage.of")} {formatBytes(maxStorageBytes)} {t("settings.usagePage.used")}
                </span>
                <span className={isStorageOver ? "text-amber-600 dark:text-amber-400 font-medium" : "text-muted-foreground"}>
                  {isStorageOver
                    ? t("overLimit.usage.overLimitLabel").replace("{count}", formatBytes(usedStorageBytes - maxStorageBytes))
                    : `${formatBytes(storageRemaining)} ${t("settings.usagePage.remaining")}`}
                </span>
              </div>
              <Progress
                value={storagePercentage}
                className={`h-2 ${isStorageOver ? "[&>div]:bg-amber-500 dark:[&>div]:bg-amber-600" : ""}`}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Plan Limits */}
      {usageSummary && (
        <div className="grid gap-4 sm:grid-cols-2">
          <UsageCard
            icon={<IconFile className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.documentsLimit")}
            description={t("settings.usagePage.documentsLimitDesc")}
            current={usageSummary.documents.current}
            max={usageSummary.documents.max}
            label={`${usageSummary.documents.current} ${t("settings.usagePage.of")} ${usageSummary.documents.max} ${t("settings.usagePage.used")}`}
            remaining={getRemainingLabel(usageSummary.documents.current, usageSummary.documents.max)}
            isOver={usageSummary.documents.current > usageSummary.documents.max}
          />
          <UsageCard
            icon={<IconDeviceDesktopAnalytics className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.imagingLimit")}
            description={t("settings.usagePage.imagingLimitDesc")}
            current={usageSummary.imaging.current}
            max={usageSummary.imaging.max}
            label={`${usageSummary.imaging.current} ${t("settings.usagePage.of")} ${usageSummary.imaging.max} ${t("settings.usagePage.used")}`}
            remaining={getRemainingLabel(usageSummary.imaging.current, usageSummary.imaging.max)}
            isOver={usageSummary.imaging.current > usageSummary.imaging.max}
          />
          <UsageCard
            icon={<IconMicrophone className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.voiceNotesLimit")}
            description={t("settings.usagePage.voiceNotesLimitDesc")}
            current={usageSummary.voiceNotes.current}
            max={usageSummary.voiceNotes.max}
            label={`${usageSummary.voiceNotes.current} ${t("settings.usagePage.of")} ${usageSummary.voiceNotes.max} ${t("settings.usagePage.used")}`}
            remaining={getRemainingLabel(usageSummary.voiceNotes.current, usageSummary.voiceNotes.max)}
            isOver={usageSummary.voiceNotes.current > usageSummary.voiceNotes.max}
          />
          <UsageCard
            icon={<IconPill className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.medicationsLimit")}
            description={t("settings.usagePage.medicationsLimitDesc")}
            current={usageSummary.medications.current}
            max={usageSummary.medications.max}
            label={`${usageSummary.medications.current} ${t("settings.usagePage.of")} ${usageSummary.medications.max} ${t("settings.usagePage.used")}`}
            remaining={getRemainingLabel(usageSummary.medications.current, usageSummary.medications.max)}
            isOver={usageSummary.medications.current > usageSummary.medications.max}
          />
          <UsageCard
            icon={<IconFolders className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.caseStudies")}
            description={t("settings.usagePage.caseStudiesDesc")}
            current={usageSummary.caseStudies.current}
            max={usageSummary.caseStudies.max}
            label={`${usageSummary.caseStudies.current} ${t("settings.usagePage.of")} ${usageSummary.caseStudies.max} ${t("settings.usagePage.used")}`}
            remaining={getRemainingLabel(usageSummary.caseStudies.current, usageSummary.caseStudies.max)}
            isOver={usageSummary.caseStudies.current > usageSummary.caseStudies.max}
          />
          <UsageCard
            icon={<IconShare className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.shares")}
            description={t("settings.usagePage.sharesDesc")}
            current={usageSummary.shares.current}
            max={usageSummary.shares.max}
            label={`${usageSummary.shares.current} ${t("settings.usagePage.of")} ${usageSummary.shares.max} ${t("settings.usagePage.used")}`}
            remaining={getRemainingLabel(usageSummary.shares.current, usageSummary.shares.max)}
            isOver={usageSummary.shares.current > usageSummary.shares.max}
          />
          <UsageCard
            icon={<IconUsers className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.profiles")}
            description={t("settings.usagePage.profilesDesc")}
            current={usageSummary.profiles.current}
            max={usageSummary.profiles.max}
            label={`${usageSummary.profiles.current} ${t("settings.usagePage.of")} ${usageSummary.profiles.max} ${t("settings.usagePage.used")}`}
            remaining={getRemainingLabel(usageSummary.profiles.current, usageSummary.profiles.max)}
            isOver={usageSummary.profiles.current > usageSummary.profiles.max}
          />
        </div>
      )}

    </div>
  );
}
