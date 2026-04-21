"use client";

import * as React from "react";
import type { OverLimitStatus } from "@/lib/utils/over-limit";

interface OverLimitContextType {
  overLimitStatus: OverLimitStatus | null;
  activeProfileRestricted: boolean;
}

const OverLimitContext = React.createContext<OverLimitContextType>({
  overLimitStatus: null,
  activeProfileRestricted: false,
});

export function useOverLimit() {
  return React.useContext(OverLimitContext);
}

interface OverLimitProviderProps {
  children: React.ReactNode;
  overLimitStatus: OverLimitStatus | null;
  activeProfileRestricted: boolean;
}

export function OverLimitProvider({
  children,
  overLimitStatus,
  activeProfileRestricted,
}: OverLimitProviderProps) {
  const value = React.useMemo(
    () => ({ overLimitStatus, activeProfileRestricted }),
    [overLimitStatus, activeProfileRestricted],
  );

  return (
    <OverLimitContext.Provider value={value}>
      {children}
    </OverLimitContext.Provider>
  );
}
