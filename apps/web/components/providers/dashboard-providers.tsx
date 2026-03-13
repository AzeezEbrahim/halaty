"use client";

import * as React from "react";
import { SearchProvider } from "./search-provider";
import { GlobalSearch } from "@/components/global-search";
import { TourProvider } from "@workspace/ui/components/tour";
import { useLocale } from "@/components/providers/locale-provider";

interface DashboardProvidersProps {
  children: React.ReactNode;
}

/**
 * Client-side providers for the dashboard.
 * Wraps dashboard content with necessary client-side context providers.
 */
export function DashboardProviders({ children }: DashboardProvidersProps) {
  const { t } = useLocale();

  const tourLabels = React.useMemo(
    () => ({
      next: t("dashboardTour.next"),
      previous: t("dashboardTour.previous"),
      finish: t("dashboardTour.finish"),
    }),
    [t]
  );

  return (
    <SearchProvider>
      <TourProvider labels={tourLabels}>
        {children}
        <GlobalSearch />
      </TourProvider>
    </SearchProvider>
  );
}
