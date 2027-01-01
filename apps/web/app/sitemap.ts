import type { MetadataRoute } from "next";
import { SHOW_PRICING } from "@/lib/constants/site";
import { locales } from "@/lib/i18n/config";
import { PUBLIC_PATHS, localizedHref } from "@/lib/i18n/routing";

const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://halaty.org";

const PRIORITY: Record<(typeof PUBLIC_PATHS)[number], number> = {
  "/": 1.0,
  "/pricing": 0.9,
  "/contact": 0.6,
  "/privacy": 0.4,
  "/terms": 0.4,
};

const FREQUENCY: Record<(typeof PUBLIC_PATHS)[number], "weekly" | "monthly"> = {
  "/": "weekly",
  "/pricing": "weekly",
  "/contact": "monthly",
  "/privacy": "monthly",
  "/terms": "monthly",
};

/**
 * Sitemap emits one entry per (path × locale) — 5 paths × 2 locales = 10 URLs.
 * Each entry carries hreflang `alternates.languages` so Google can link the
 * EN and AR versions as translations of each other (vs. duplicate content).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return PUBLIC_PATHS.filter((path) => SHOW_PRICING || path !== "/pricing").flatMap((path) => {
    const languages: Record<string, string> = {};
    for (const lang of locales) {
      languages[lang] = `${baseUrl}${localizedHref(lang, path)}`;
    }
    languages["x-default"] = `${baseUrl}${localizedHref("en", path)}`;

    return locales.map((lang) => ({
      url: `${baseUrl}${localizedHref(lang, path)}`,
      lastModified,
      changeFrequency: FREQUENCY[path],
      priority: PRIORITY[path],
      alternates: { languages },
    }));
  });
}
