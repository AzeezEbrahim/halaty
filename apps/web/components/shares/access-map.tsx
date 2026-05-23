"use client";

import * as React from "react";
import {
  Map,
  MapMarker,
  MarkerContent,
  MarkerPopup,
  MapControls,
} from "@workspace/ui/components/ui/map";
import { useLocale } from "@/components/providers/locale-provider";
import type { AccessMapPoint } from "@/lib/queries/shares";

interface AccessMapProps {
  points: AccessMapPoint[];
}

function formatDateTime(dateString: string, locale: string): string {
  return new Date(dateString).toLocaleString(
    locale === "ar" ? "ar-SA-u-nu-latn" : "en-US",
    { calendar: "gregory",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    },
  );
}

function getMarkerSize(count: number): number {
  if (count >= 50) return 40;
  if (count >= 10) return 32;
  if (count >= 5) return 28;
  return 24;
}

// Default center: world view
const DEFAULT_CENTER: [number, number] = [0.0, 37.803];
const DEFAULT_ZOOM = 0.6;

export function AccessMap({ points }: AccessMapProps) {
  const { t, locale } = useLocale();

  return (
    <Map
      className="h-[350px] w-full rounded-lg overflow-hidden border"
      center={DEFAULT_CENTER}
      zoom={DEFAULT_ZOOM}
    >
      <MapControls position="bottom-right" showZoom />
      {points.map((point) => {
        const size = getMarkerSize(point.count);
        const locationLabel = point.city
          ? `${point.city}, ${point.country_code}`
          : point.country_code || t("shareDetail.unknownLocation");

        return (
          <MapMarker
            key={`${point.latitude}-${point.longitude}-${point.city}`}
            latitude={point.latitude}
            longitude={point.longitude}
          >
            <MarkerContent>
              <div
                className="flex items-center justify-center rounded-full bg-primary text-primary-foreground font-semibold text-xs shadow-md border-2 border-background"
                style={{ width: size, height: size }}
              >
                {point.count}
              </div>
            </MarkerContent>
            <MarkerPopup closeButton>
              <div className="min-w-[160px] space-y-1.5">
                <p className="font-semibold text-sm">{locationLabel}</p>
                <div className="text-xs text-muted-foreground space-y-0.5">
                  <p>
                    {t("shareDetail.accessCount")}: {point.count}
                  </p>
                  <p>
                    {t("shareDetail.lastAccess")}:{" "}
                    {formatDateTime(point.last_accessed_at, locale)}
                  </p>
                </div>
              </div>
            </MarkerPopup>
          </MapMarker>
        );
      })}
    </Map>
  );
}
