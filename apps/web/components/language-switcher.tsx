"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "@/components/providers/locale-provider";
import { usePathnameWithoutLocale } from "@/lib/hooks/use-pathname-without-locale";
import { localizedHref } from "@/lib/i18n/routing";
import { cn } from "@workspace/ui/lib/utils";

export function LanguageSwitcher() {
  const { locale, setLocale } = useLocale();
  const router = useRouter();
  const { pathnameWithoutLocale, currentUrlLocale } = usePathnameWithoutLocale();

  const toggle = () => {
    const next = locale === "en" ? "ar" : "en";
    // Always update the cookie so /dashboard, /share etc. inherit the choice.
    setLocale(next);
    if (currentUrlLocale) {
      // On a /en/* or /ar/* page → navigate to the same path under the other locale.
      router.push(localizedHref(next, pathnameWithoutLocale));
    } else {
      // Cookie-based pages (dashboard, share, auth, signup): hard reload so the
      // server picks up the just-written cookie cleanly. router.refresh() leaves
      // some client components in a stale-context state — direction flips but
      // translation strings don't until the next manual refresh. The cost of a
      // hard reload here is acceptable because users only toggle language rarely.
      window.location.reload();
    }
  };

  return (
    <button
      onClick={toggle}
      className="relative inline-flex h-7 w-[70px] shrink-0 items-center justify-around rounded-full bg-muted transition-colors hover:bg-muted/80 cursor-pointer"
      aria-label="Change language"
    >
      <span
        className={cn(
          "absolute top-0.5 h-6 w-[34px] rounded-full bg-background shadow-sm transition-all duration-200 ease-in-out",
          locale === "en" ? "start-[2px]" : "end-[2px]"
        )}
      />
      <span
        className={cn(
          "relative z-10 text-[11px] font-semibold transition-colors duration-200",
          locale === "en" ? "text-foreground" : "text-muted-foreground"
        )}
      >
        EN
      </span>
      <span
        className={cn(
          "relative z-10 text-[11px] font-semibold transition-colors duration-200",
          locale === "ar" ? "text-foreground" : "text-muted-foreground"
        )}
      >
        ع
      </span>
    </button>
  );
}
