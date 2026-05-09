"use client";

import * as React from "react";
import { IconChartLine } from "@tabler/icons-react";
import type { ProfileLabResult, ProfileVitalResult } from "@/hooks/use-health-trends";
import { groupLabsByTest } from "@/hooks/use-health-trends";
import { LabTrendChart } from "./lab-trend-chart";
import { VitalTrendChart } from "./vital-trend-chart";
import { TrendTable } from "./trend-table";

export function TrendExplorer({
  labs,
  vitals,
  t,
  onDotClick,
}: {
  labs: ProfileLabResult[];
  vitals: ProfileVitalResult[];
  t: (key: string) => string;
  /**
   * Optional override for clicks on a data point in the lab chart. The
   * dashboard's default opens the source document in a new tab; the
   * share page provides this override to scroll to the doc inline.
   */
  onDotClick?: (docId: string, labId: string) => void;
}) {
  // Auto-select the first lab test if available
  const firstLabKey = React.useMemo(() => {
    const grouped = groupLabsByTest(labs);
    const first = grouped.keys().next();
    return first.done ? "" : first.value;
  }, [labs]);

  const [selectedItem, setSelectedItem] = React.useState<string>("");
  const [activeTab, setActiveTab] = React.useState<"labs" | "vitals">("labs");

  // Set initial selection when data loads
  React.useEffect(() => {
    if (!selectedItem && firstLabKey) {
      setSelectedItem(firstLabKey);
    }
  }, [firstLabKey, selectedItem]);

  const handleTabChange = React.useCallback((tab: string) => {
    setActiveTab(tab as "labs" | "vitals");
    setSelectedItem("");
  }, []);

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold flex items-center gap-2">
        <IconChartLine className="h-4 w-4" />
        {t("healthData.trends.explorer")}
      </h3>
      <div className="grid gap-4 lg:grid-cols-2">
        {activeTab === "labs" ? (
          <LabTrendChart labs={labs} selectedTest={selectedItem} t={t} onDotClick={onDotClick} />
        ) : (
          <VitalTrendChart vitals={vitals} selectedVital={selectedItem} t={t} />
        )}
        <TrendTable
          labs={labs}
          vitals={vitals}
          selectedItem={selectedItem}
          onSelectItem={setSelectedItem}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          t={t}
        />
      </div>
    </div>
  );
}
