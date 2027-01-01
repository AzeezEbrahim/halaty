"use client";

import { useLocale } from "@/components/providers/locale-provider";

/** Shown on every dashboard page of the public demo. */
export function DemoBanner() {
  const { t } = useLocale();
  return (
    <div className="border-b bg-primary px-4 py-2 text-center text-sm text-primary-foreground">
      {t("demo.banner")}
    </div>
  );
}
