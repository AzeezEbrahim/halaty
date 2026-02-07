"use client";

import {
  IconMessageChatbot,
  IconMessageQuestion,
  IconFileDescription,
  IconChartLine,
  IconPill,
  IconBrain,
} from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { useLocale } from "@/components/providers/locale-provider";

const featureIcons = [
  IconMessageQuestion,
  IconFileDescription,
  IconChartLine,
  IconPill,
  IconBrain,
];

const featureKeys = [
  "askQuestions",
  "summarize",
  "trends",
  "medications",
  "contextual",
] as const;

export function AIAssistantPageClient() {
  const { t } = useLocale();

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 p-4 lg:p-6">
      <div className="flex flex-col items-center gap-4 text-center max-w-lg">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
          <IconMessageChatbot className="h-10 w-10 text-primary" />
        </div>

        <Badge variant="secondary" className="text-sm">
          {t("aiAssistant.comingSoon")}
        </Badge>

        <div className="space-y-2">
          <h1 className="text-2xl font-semibold">{t("aiAssistant.title")}</h1>
          <p className="text-muted-foreground">{t("aiAssistant.subtitle")}</p>
        </div>

        <p className="text-sm text-muted-foreground">
          {t("aiAssistant.comingSoonDesc")}
        </p>
      </div>

      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle className="text-base">{t("aiAssistant.features.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3">
            {featureKeys.map((key, index) => {
              const FeatureIcon = featureIcons[index]!;
              return (
                <li key={key} className="flex items-center gap-3 text-sm text-muted-foreground">
                  <FeatureIcon className="h-4 w-4 shrink-0 text-primary" />
                  <span>{t(`aiAssistant.features.${key}`)}</span>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
