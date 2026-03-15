import {
  IconFileText,
  IconAlertTriangle,
  IconHeart,
  IconPill,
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
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <CardTitle className="text-sm font-medium">{t("healthData.stats.labResults")}</CardTitle>
          <IconFileText className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalLabResults}</div>
          <p className="text-xs text-muted-foreground">{t("healthData.stats.extractedFromDocs")}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <CardTitle className="text-sm font-medium">{t("healthData.stats.abnormalResults")}</CardTitle>
          <IconAlertTriangle className="h-4 w-4 text-destructive" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-destructive">{stats.abnormalResults}</div>
          <p className="text-xs text-muted-foreground">
            {stats.totalLabResults > 0
              ? t("healthData.stats.ofTotal").replace("{percent}", String(Math.round((stats.abnormalResults / stats.totalLabResults) * 100)))
              : t("healthData.stats.noResultsYet")}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <CardTitle className="text-sm font-medium">{t("healthData.stats.vitalSigns")}</CardTitle>
          <IconHeart className="h-4 w-4 text-muted-foreground" />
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
          <CardTitle className="text-sm font-medium">{t("healthData.stats.medications")} & {t("healthData.stats.diagnoses")}</CardTitle>
          <IconPill className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.totalMedications + stats.totalDiagnoses}</div>
          <p className="text-xs text-muted-foreground">{t("healthData.stats.aiExtracted")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
