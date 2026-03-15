import {
  IconFlask,
  IconHeartbeat,
  IconPill,
  IconStethoscope,
} from "@tabler/icons-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";

interface StatsCardsProps {
  stats: {
    totalLabResults: number;
    abnormalResults: number;
    totalVitalSigns: number;
    vitalTypes: string[];
    totalMedications: number;
    totalDiagnoses: number;
  };
  t: (key: string) => string;
}

export function StatsCards({ stats, t }: StatsCardsProps) {
  const abnormalPct = stats.totalLabResults > 0
    ? Math.round((stats.abnormalResults / stats.totalLabResults) * 100)
    : 0;

  return (
    <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <CardTitle className="text-sm font-medium">{t("healthData.stats.labResults")}</CardTitle>
          <IconFlask className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalLabResults}</div>
          {stats.abnormalResults > 0 ? (
            <p className="text-xs text-destructive">
              {stats.abnormalResults} {t("documentDetail.ai.abnormal")} ({abnormalPct}%)
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">{t("healthData.stats.extractedFromDocs")}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <CardTitle className="text-sm font-medium">{t("healthData.stats.vitalSigns")}</CardTitle>
          <IconHeartbeat className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalVitalSigns}</div>
          <p className="text-xs text-muted-foreground">
            {t("healthData.stats.typesTracked").replace("{count}", String(stats.vitalTypes.length))}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <CardTitle className="text-sm font-medium">{t("healthData.stats.medications")}</CardTitle>
          <IconPill className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalMedications}</div>
          <p className="text-xs text-muted-foreground">{t("healthData.stats.extractedFromDocs")}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <CardTitle className="text-sm font-medium">{t("healthData.stats.diagnoses")}</CardTitle>
          <IconStethoscope className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalDiagnoses}</div>
          <p className="text-xs text-muted-foreground">{t("healthData.stats.extractedFromDocs")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
