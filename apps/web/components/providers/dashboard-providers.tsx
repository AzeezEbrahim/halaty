"use client";

import * as React from "react";
import { SearchProvider } from "./search-provider";
import { GlobalSearch } from "@/components/global-search";

interface DashboardProvidersProps {
  children: React.ReactNode;
}

/**
 * Client-side providers for the dashboard.
 * Wraps dashboard content with necessary client-side context providers.
 */
export function DashboardProviders({ children }: DashboardProvidersProps) {
  return (
    <SearchProvider>
      {children}
      <GlobalSearch />
    </SearchProvider>
  );
}
