"use client";

import * as React from "react";
import {
  IconActivity,
  IconSparkles,
  IconLoader2,
} from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import type { Profile } from "@/lib/queries/profile";
import { useLocale } from "@/components/providers/locale-provider";
import {
  useProfileLabTrends,
  useProfileVitalTrends,
  useProfileMedications,
  useProfileVitalSigns,
  useProfileDiagnoses,
} from "@/hooks/use-health-trends";

import { StatsCards } from "./_components/stats-cards";
import { TrendExplorer } from "./_components/trend-explorer";
import { AllEntitiesTable } from "./_components/all-entities-table";

interface HealthDataPageClientProps {
  activeProfile: Profile | null;
  stats: {
    totalLabResults: number;
    abnormalResults: number;
    recentTestNames: string[];
    totalVitalSigns: number;
    vitalTypes: string[];
    totalMedications: number;
    totalDiagnoses: number;
    needsReviewCount: number;
  };
}

export function HealthDataPageClient({
  activeProfile,
  stats,
}: HealthDataPageClientProps) {
  const { t } = useLocale();

  const profileId = activeProfile?.id ?? null;
  const [dataVersion, setDataVersion] = React.useState(0);
  const refreshData = React.useCallback(() => setDataVersion((v) => v + 1), []);

  // Client-side hooks for trend explorer + entity table (fetch ALL data)
  const { labs: trendLabs, loading: labsLoading } = useProfileLabTrends(profileId, dataVersion);
  const { vitals: trendVitals, loading: vitalsLoading } = useProfileVitalTrends(profileId, dataVersion);
  const { medications: profileMeds, loading: medsLoading } = useProfileMedications(profileId, dataVersion);
  const { vitalSigns: profileVitals, loading: profileVitalsLoading } = useProfileVitalSigns(profileId, dataVersion);
  const { diagnoses: profileDiagnoses, loading: dxLoading } = useProfileDiagnoses(profileId, dataVersion);

  const totalEntities = stats.totalLabResults + stats.totalVitalSigns + stats.totalMedications + stats.totalDiagnoses;
  const trendsLoading = labsLoading || vitalsLoading;
  const entitiesLoading = labsLoading || medsLoading || profileVitalsLoading || dxLoading;

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <IconActivity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">{t("healthData.title")}</h1>
            <p className="text-sm text-muted-foreground">{t("healthData.subtitle")}</p>
          </div>
        </div>
        {totalEntities > 0 && (
          <Badge variant="outline" className="gap-1.5 text-xs self-start sm:self-auto">
            <IconSparkles className="h-3 w-3" />
            {t("healthData.totalExtracted").replace("{count}", String(totalEntities))}
          </Badge>
        )}
      </div>

      {/* Stats Cards */}
      <StatsCards stats={stats} t={t} />

      {/* Trend Explorer — chart + table */}
      {trendsLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
          <IconLoader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm">{t("healthData.trends.loading")}</span>
        </div>
      ) : (
        <TrendExplorer labs={trendLabs} vitals={trendVitals} t={t} />
      )}

      {/* All Entities Table — grouped by document */}
      {!entitiesLoading && (
        <AllEntitiesTable
          labs={trendLabs}
          medications={profileMeds}
          vitalSigns={profileVitals}
          diagnoses={profileDiagnoses}
          t={t}
          onDataChanged={refreshData}
        />
      )}

    </div>
  );
}
