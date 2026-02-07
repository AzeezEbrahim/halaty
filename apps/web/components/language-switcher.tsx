"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { IconLanguage, IconCheck } from "@tabler/icons-react";
import { useLocale } from "@/components/providers/locale-provider";
import { locales, localeNames } from "@/lib/i18n/config";

/**
 * Language switcher component for the navbar.
 * Allows users to quickly switch between English and Arabic.
 */
export function LanguageSwitcher() {
  const { locale, setLocale, isRtl } = useLocale();
  const router = useRouter();

  const handleLocaleChange = (newLocale: typeof locale) => {
    setLocale(newLocale);
    // Refresh the page to re-render server components with new locale
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9"
          aria-label="Change language"
        >
          <IconLanguage className="h-5 w-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={isRtl ? "start" : "end"} className="w-40">
        {locales.map((loc) => (
          <DropdownMenuItem
            key={loc}
            onClick={() => handleLocaleChange(loc)}
            className="flex items-center justify-between cursor-pointer"
          >
            <span className={loc === "ar" ? "font-arabic" : undefined}>
              {localeNames[loc]}
            </span>
            {locale === loc && (
              <IconCheck className="h-4 w-4 text-primary" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
