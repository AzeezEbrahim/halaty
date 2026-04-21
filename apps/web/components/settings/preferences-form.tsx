"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import {
  IconSun,
  IconMoon,
  IconDeviceDesktop,
  IconLanguage,
} from "@tabler/icons-react";
import { Label } from "@workspace/ui/components/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { cn } from "@workspace/ui/lib/utils";
import { useLocale } from "@/components/providers/locale-provider";
import type { Locale } from "@/lib/i18n/config";

const themes = [
  {
    value: "light",
    label: "Light",
    description: "Use a light background",
    icon: IconSun,
  },
  {
    value: "dark",
    label: "Dark",
    description: "Use a dark background",
    icon: IconMoon,
  },
  {
    value: "system",
    label: "System",
    description: "Follow system preference",
    icon: IconDeviceDesktop,
  },
];

const languages: Array<{
  value: Locale;
  label: string;
  nativeLabel: string;
  description: string;
}> = [
  {
    value: "en",
    label: "English",
    nativeLabel: "English",
    description: "Left-to-right",
  },
  {
    value: "ar",
    label: "Arabic",
    nativeLabel: "العربية",
    description: "Right-to-left",
  },
];

export function PreferencesForm() {
  const { theme, setTheme } = useTheme();
  const { locale, setLocale, t } = useLocale();
  const [mounted, setMounted] = React.useState(false);

  // Avoid hydration mismatch
  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Language</CardTitle>
            <CardDescription>
              Choose your preferred language.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-24 animate-pulse rounded-lg bg-muted" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>
              Customize how the app looks on your device.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-32 animate-pulse rounded-lg bg-muted" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Language Selection */}
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.language")}</CardTitle>
          <CardDescription>
            Choose your preferred language for the interface.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Label>{t("settings.language")}</Label>
            <div className="grid gap-4 sm:grid-cols-2">
              {languages.map((lang) => {
                const isSelected = locale === lang.value;

                return (
                  <button
                    key={lang.value}
                    type="button"
                    onClick={() => setLocale(lang.value)}
                    className={cn(
                      "flex items-center gap-4 rounded-lg border-2 p-4 text-start transition-colors",
                      isSelected
                        ? "border-primary bg-primary/5"
                        : "border-muted hover:border-muted-foreground/50"
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-full",
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      <IconLanguage className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-medium">{lang.nativeLabel}</div>
                      <div className="text-xs text-muted-foreground">
                        {lang.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Theme Selection */}
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.theme")}</CardTitle>
          <CardDescription>
            Customize how the app looks on your device.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Label>Theme</Label>
            <div className="grid gap-4 sm:grid-cols-3">
              {themes.map((t) => {
                const Icon = t.icon;
                const isSelected = theme === t.value;

                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setTheme(t.value)}
                    className={cn(
                      "flex flex-col items-center gap-2 rounded-lg border-2 p-4 text-center transition-colors",
                      isSelected
                        ? "border-primary bg-primary/5"
                        : "border-muted hover:border-muted-foreground/50"
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-full",
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-medium">{t.label}</div>
                      <div className="text-xs text-muted-foreground">
                        {t.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
