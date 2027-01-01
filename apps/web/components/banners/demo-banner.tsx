"use client";

import { useLocale } from "@/components/providers/locale-provider";
import { SOURCE_URL } from "@/lib/constants/site";

/** Shown on every dashboard page of the public demo. */
export function DemoBanner() {
  const { t } = useLocale();
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b bg-primary px-4 py-2 text-center text-sm text-primary-foreground">
      <span>{t("demo.banner")}</span>
      <a href={SOURCE_URL} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-4">
        {t("demo.getCode")}
      </a>
    </div>
  );
}
