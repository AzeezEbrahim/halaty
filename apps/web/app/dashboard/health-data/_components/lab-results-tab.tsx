"use client";

import * as React from "react";
import { IconSearch } from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { Input } from "@workspace/ui/components/input";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import type { LabResultWithDocument } from "@/lib/queries/health-data";
import { LabResultItem } from "./lab-result-item";
import { EmptyState } from "./empty-state";

export function LabResultsTab({
  labResults,
  t,
  locale,
}: {
  labResults: LabResultWithDocument[];
  t: (key: string) => string;
  locale: string;
}) {
  const [searchQuery, setSearchQuery] = React.useState("");

  const filteredResults = React.useMemo(() => {
    if (!searchQuery) return labResults;
    const query = searchQuery.toLowerCase();
    return labResults.filter(
      (r) =>
        r.test_name.toLowerCase().includes(query) ||
        r.document?.title?.toLowerCase().includes(query) ||
        r.document?.hospital_name?.toLowerCase().includes(query)
    );
  }, [labResults, searchQuery]);

  const groupedResults = React.useMemo(() => {
    const groups: Record<string, LabResultWithDocument[]> = {};
    filteredResults.forEach((result) => {
      const key = result.test_name;
      if (!groups[key]) groups[key] = [];
      groups[key]!.push(result);
    });
    return groups;
  }, [filteredResults]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <IconSearch className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={t("healthData.searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="ps-9"
          />
        </div>
        <Badge variant="secondary">{filteredResults.length} {t("healthData.results")}</Badge>
      </div>

      <Tabs defaultValue="all">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="all">{t("healthData.tabs.all")}</TabsTrigger>
          <TabsTrigger value="abnormal" className="text-destructive">{t("healthData.tabs.abnormal")}</TabsTrigger>
          <TabsTrigger value="grouped">{t("healthData.tabs.byTest")}</TabsTrigger>
        </TabsList>

        <ScrollArea className="h-[500px] mt-4">
          <TabsContent value="all" className="mt-0 space-y-2">
            {filteredResults.length === 0 ? (
              <EmptyState message={t("healthData.noLabResults")} description={t("healthData.noLabResultsDesc")} />
            ) : (
              filteredResults.map((result) => (
                <LabResultItem key={result.id} result={result} locale={locale} noDateText={t("healthData.noDate")} criticalText={t("healthData.critical")} abnormalText={t("healthData.abnormal")} refText={t("healthData.ref")} />
              ))
            )}
          </TabsContent>

          <TabsContent value="abnormal" className="mt-0 space-y-2">
            {filteredResults.filter((r) => r.is_abnormal).length === 0 ? (
              <EmptyState message={t("healthData.noAbnormalResults")} description={t("healthData.allInRange")} />
            ) : (
              filteredResults.filter((r) => r.is_abnormal).map((result) => (
                <LabResultItem key={result.id} result={result} locale={locale} noDateText={t("healthData.noDate")} criticalText={t("healthData.critical")} abnormalText={t("healthData.abnormal")} refText={t("healthData.ref")} />
              ))
            )}
          </TabsContent>

          <TabsContent value="grouped" className="mt-0 space-y-4">
            {Object.entries(groupedResults).length === 0 ? (
              <EmptyState message={t("healthData.noLabResults")} description={t("healthData.noLabResultsDesc")} />
            ) : (
              Object.entries(groupedResults).map(([testName, results]) => (
                <div key={testName} className="space-y-2">
                  <div className="flex items-center justify-between px-2">
                    <span className="text-sm font-medium">{testName}</span>
                    <Badge variant="outline">{results.length}</Badge>
                  </div>
                  {results.map((result) => (
                    <LabResultItem key={result.id} result={result} compact locale={locale} noDateText={t("healthData.noDate")} criticalText={t("healthData.critical")} abnormalText={t("healthData.abnormal")} refText={t("healthData.ref")} />
                  ))}
                </div>
              ))
            )}
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </div>
  );
}
