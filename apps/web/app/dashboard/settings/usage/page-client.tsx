"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Progress } from "@workspace/ui/components/progress";
import { Badge } from "@workspace/ui/components/badge";
import {
  IconSparkles,
  IconCloud,
  IconFiles,
  IconFolders,
  IconShare,
  IconUsers,
  IconFileText,
  IconPhoto,
  IconPill,
  IconDots,
  IconFileAnalytics,
  IconScan,
  IconCoin,
  IconEye,
  IconMicrophone,
  IconRobot,
} from "@tabler/icons-react";
import type { Subscription } from "@/lib/queries/subscription";
import type { StorageUsage, AiCredits, DetailedUsage } from "@/lib/queries/usage";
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
  detailedUsage: DetailedUsage;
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
  label?: string;
  remaining?: string;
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
            <span className="font-medium">
              {label ?? `${current} / ${max}`}
            </span>
            <span className="text-muted-foreground">
              {remaining ?? `${max - current} remaining`}
            </span>
          </div>
          <Progress value={percentage} className="h-2" />
        </div>
      </CardContent>
    </Card>
  );
}

function StatItem({
  icon,
  label,
  value,
  unit,
  badge,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  unit?: string;
  badge?: string;
}) {
  return (
    <div className="flex items-center justify-between py-3">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
          {icon}
        </div>
        <span className="text-sm font-medium">{label}</span>
      </div>
      <div className="flex items-center gap-2">
        {badge ? (
          <Badge variant="secondary" className="text-xs">
            {badge}
          </Badge>
        ) : (
          <span className="text-sm tabular-nums text-muted-foreground">
            {value} {unit && <span className="text-xs">{unit}</span>}
          </span>
        )}
      </div>
    </div>
  );
}

export function UsagePageClient({
  subscription,
  storageUsage,
  aiCredits,
  usageSummary,
  detailedUsage,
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

      {/* Storage Breakdown */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <IconCloud className="h-5 w-5 text-primary" />
            <CardTitle>{t("settings.usagePage.storageBreakdown")}</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="divide-y">
            <StatItem
              icon={<IconFileText className="h-4 w-4 text-muted-foreground" />}
              label={t("settings.usagePage.documentsStorage")}
              value={`${formatBytes(detailedUsage.storageBreakdown.documents.bytes)} (${detailedUsage.storageBreakdown.documents.count} ${t("settings.usagePage.files")})`}
            />
            <StatItem
              icon={<IconPhoto className="h-4 w-4 text-muted-foreground" />}
              label={t("settings.usagePage.imagingStorage")}
              value={`${formatBytes(detailedUsage.storageBreakdown.imaging.bytes)} (${detailedUsage.storageBreakdown.imaging.count} ${t("settings.usagePage.studies")})`}
            />
            <StatItem
              icon={<IconPill className="h-4 w-4 text-muted-foreground" />}
              label={t("settings.usagePage.medicationsStorage")}
              value={formatBytes(detailedUsage.storageBreakdown.medications.bytes)}
            />
            <StatItem
              icon={<IconDots className="h-4 w-4 text-muted-foreground" />}
              label={t("settings.usagePage.otherStorage")}
              value={formatBytes(detailedUsage.storageBreakdown.avatars.bytes + detailedUsage.storageBreakdown.thumbnails.bytes)}
            />
          </div>
        </CardContent>
      </Card>

      {/* AI Activity */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <IconSparkles className="h-5 w-5 text-primary" />
            <CardTitle>{t("settings.usagePage.aiActivity")}</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="divide-y">
            <StatItem
              icon={<IconFileAnalytics className="h-4 w-4 text-muted-foreground" />}
              label={t("settings.usagePage.documentsProcessed")}
              value={detailedUsage.aiOperations.documentsProcessed}
              unit={t("settings.usagePage.documents")}
            />
            <StatItem
              icon={<IconScan className="h-4 w-4 text-muted-foreground" />}
              label={t("settings.usagePage.pagesScanned")}
              value={detailedUsage.aiOperations.pagesProcessed}
              unit={t("settings.usagePage.pages")}
            />
            <StatItem
              icon={<IconCoin className="h-4 w-4 text-muted-foreground" />}
              label={t("settings.usagePage.creditsUsedPeriod")}
              value={`${creditsUsed} ${t("settings.usagePage.of")} ${creditsTotal}`}
            />
          </div>
        </CardContent>
      </Card>

      {/* Share Activity */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <IconEye className="h-5 w-5 text-primary" />
            <CardTitle>{t("settings.usagePage.shareActivity")}</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="divide-y">
            <StatItem
              icon={<IconEye className="h-4 w-4 text-muted-foreground" />}
              label={t("settings.usagePage.totalShareViews")}
              value={detailedUsage.shareViews.totalViews}
              unit={t("settings.usagePage.views")}
            />
          </div>
        </CardContent>
      </Card>

      {/* Coming Soon */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <IconSparkles className="h-5 w-5 text-primary" />
            <CardTitle>{t("settings.usagePage.comingSoon")}</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="divide-y">
            <StatItem
              icon={<IconMicrophone className="h-4 w-4 text-muted-foreground" />}
              label={t("settings.usagePage.voiceMinutes")}
              value=""
              badge={t("settings.usagePage.comingSoon")}
            />
            <StatItem
              icon={<IconRobot className="h-4 w-4 text-muted-foreground" />}
              label={t("settings.usagePage.assistantQueries")}
              value=""
              badge={t("settings.usagePage.comingSoon")}
            />
          </div>
        </CardContent>
      </Card>

      {/* Records, Case Studies, Shares, Profiles */}
      {usageSummary && (
        <div className="grid gap-4 sm:grid-cols-2">
          <UsageCard
            icon={<IconFiles className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.records")}
            description={t("settings.usagePage.recordsDesc")}
            current={usageSummary.records.current}
            max={usageSummary.records.max}
            label={`${usageSummary.records.current} ${t("settings.usagePage.of")} ${usageSummary.records.max} ${t("settings.usagePage.used")}`}
            remaining={`${usageSummary.records.max - usageSummary.records.current} ${t("settings.usagePage.remaining")}`}
          />
          <UsageCard
            icon={<IconFolders className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.caseStudies")}
            description={t("settings.usagePage.caseStudiesDesc")}
            current={usageSummary.caseStudies.current}
            max={usageSummary.caseStudies.max}
            label={`${usageSummary.caseStudies.current} ${t("settings.usagePage.of")} ${usageSummary.caseStudies.max} ${t("settings.usagePage.used")}`}
            remaining={`${usageSummary.caseStudies.max - usageSummary.caseStudies.current} ${t("settings.usagePage.remaining")}`}
          />
          <UsageCard
            icon={<IconShare className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.shares")}
            description={t("settings.usagePage.sharesDesc")}
            current={usageSummary.shares.current}
            max={usageSummary.shares.max}
            label={`${usageSummary.shares.current} ${t("settings.usagePage.of")} ${usageSummary.shares.max} ${t("settings.usagePage.used")}`}
            remaining={`${usageSummary.shares.max - usageSummary.shares.current} ${t("settings.usagePage.remaining")}`}
          />
          <UsageCard
            icon={<IconUsers className="h-5 w-5 text-primary" />}
            title={t("settings.usagePage.profiles")}
            description={t("settings.usagePage.profilesDesc")}
            current={usageSummary.profiles.current}
            max={usageSummary.profiles.max}
            label={`${usageSummary.profiles.current} ${t("settings.usagePage.of")} ${usageSummary.profiles.max} ${t("settings.usagePage.used")}`}
            remaining={`${usageSummary.profiles.max - usageSummary.profiles.current} ${t("settings.usagePage.remaining")}`}
          />
        </div>
      )}
    </div>
  );
}
