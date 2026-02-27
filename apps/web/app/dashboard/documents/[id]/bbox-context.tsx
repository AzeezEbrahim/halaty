"use client";

import * as React from "react";
import type { ExtractionSource } from "@/lib/queries/documents";

export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  page_width: number;
  page_height: number;
  page_number?: number;
}

interface BboxHighlightContextType {
  hoveredEntityId: string | null;
  setHoveredEntityId: (id: string | null) => void;
  hoveredBboxes: BoundingBox[];
}

const BboxHighlightContext = React.createContext<BboxHighlightContextType>({
  hoveredEntityId: null,
  setHoveredEntityId: () => {},
  hoveredBboxes: [],
});

export function useBboxHighlight() {
  return React.useContext(BboxHighlightContext);
}

interface BboxHighlightProviderProps {
  extractionSources: ExtractionSource[];
  children: React.ReactNode;
}

export function BboxHighlightProvider({
  extractionSources,
  children,
}: BboxHighlightProviderProps) {
  const [hoveredEntityId, setHoveredEntityId] = React.useState<string | null>(null);

  // Build a map of entity_id -> BoundingBox[] from extraction_sources
  const entityBboxMap = React.useMemo(() => {
    const map = new Map<string, BoundingBox[]>();
    for (const source of extractionSources) {
      if (!source.entity_id || !source.bounding_box) continue;
      const raw = source.bounding_box as unknown as Record<string, unknown>;
      const bbox: BoundingBox = {
        x1: Number(raw.x1),
        y1: Number(raw.y1),
        x2: Number(raw.x2),
        y2: Number(raw.y2),
        page_width: Number(raw.page_width),
        page_height: Number(raw.page_height),
        page_number: (raw.page as number) ?? source.page_number ?? undefined,
      };
      if (
        isNaN(bbox.x1) || isNaN(bbox.y1) ||
        isNaN(bbox.x2) || isNaN(bbox.y2) ||
        isNaN(bbox.page_width) || isNaN(bbox.page_height) ||
        bbox.page_width === 0 || bbox.page_height === 0
      ) {
        continue;
      }
      const existing = map.get(source.entity_id) ?? [];
      existing.push(bbox);
      map.set(source.entity_id, existing);
    }
    return map;
  }, [extractionSources]);

  const hoveredBboxes = React.useMemo(() => {
    if (!hoveredEntityId) return [];
    return entityBboxMap.get(hoveredEntityId) ?? [];
  }, [hoveredEntityId, entityBboxMap]);

  const value = React.useMemo(
    () => ({ hoveredEntityId, setHoveredEntityId, hoveredBboxes }),
    [hoveredEntityId, hoveredBboxes]
  );

  return (
    <BboxHighlightContext.Provider value={value}>
      {children}
    </BboxHighlightContext.Provider>
  );
}
