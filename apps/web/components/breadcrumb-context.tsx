'use client';

import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';

interface BreadcrumbContextType {
  dynamicLabels: Record<string, string>;
  setDynamicLabel: (segment: string, label: string) => void;
  clearDynamicLabel: (segment: string) => void;
}

const BreadcrumbContext = createContext<BreadcrumbContextType | null>(null);

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [dynamicLabels, setDynamicLabels] = useState<Record<string, string>>({});

  const setDynamicLabel = useCallback((segment: string, label: string) => {
    setDynamicLabels(prev => ({ ...prev, [segment]: label }));
  }, []);

  const clearDynamicLabel = useCallback((segment: string) => {
    setDynamicLabels(prev => {
      const { [segment]: _, ...rest } = prev;
      return rest;
    });
  }, []);

  return (
    <BreadcrumbContext.Provider value={{ dynamicLabels, setDynamicLabel, clearDynamicLabel }}>
      {children}
    </BreadcrumbContext.Provider>
  );
}

export function useBreadcrumb() {
  const context = useContext(BreadcrumbContext);
  if (!context) {
    throw new Error('useBreadcrumb must be used within a BreadcrumbProvider');
  }
  return context;
}

// Hook to set a breadcrumb label for a dynamic segment (like a UUID)
export function useBreadcrumbLabel(segment: string | undefined, label: string | undefined) {
  const { setDynamicLabel, clearDynamicLabel } = useBreadcrumb();

  // Set label on mount/update, clear on unmount
  if (typeof window !== 'undefined' && segment && label) {
    // Use useEffect-like behavior but synchronously for SSR compatibility
    setDynamicLabel(segment, label);
  }

  return null;
}
