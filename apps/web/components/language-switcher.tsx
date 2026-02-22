"use client";

import { useRouter } from "next/navigation";
import { Button } from "@workspace/ui/components/button";
import { useLocale } from "@/components/providers/locale-provider";

export function LanguageSwitcher() {
  const { locale, setLocale } = useLocale();
  const router = useRouter();

  const toggle = () => {
    const next = locale === "en" ? "ar" : "en";
    setLocale(next);
    router.refresh();
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-sm text-muted-foreground hover:text-foreground px-2"
      onClick={toggle}
      aria-label="Change language"
    >
      {locale === "en" ? "عربي" : "English"}
    </Button>
  );
}
