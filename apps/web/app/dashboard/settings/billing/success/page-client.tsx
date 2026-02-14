"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardTitle } from "@workspace/ui/components/card";
import { IconCheck, IconLoader2 } from "@tabler/icons-react";
import { useTheme } from "next-themes";
import confetti from "canvas-confetti";
import { useLocale } from "@/components/providers/locale-provider";

interface CheckoutSuccessClientProps {
  currentTier: string | null;
}

export function CheckoutSuccessClient({ currentTier }: CheckoutSuccessClientProps) {
  const router = useRouter();
  const { t } = useLocale();
  const { resolvedTheme } = useTheme();
  const [initialTier] = React.useState(currentTier);
  // If session was lost (currentTier is null), show activated immediately —
  // the webhook already processed the subscription, no point polling.
  const [isActivated, setIsActivated] = React.useState(
    currentTier === null || (currentTier !== "free")
  );
  const confettiFired = React.useRef(false);
  const [timedOut, setTimedOut] = React.useState(false);

  // Poll for tier change by refreshing server component data
  React.useEffect(() => {
    if (isActivated) return;

    const interval = setInterval(() => {
      router.refresh();
    }, 2000);

    // Stop polling after 60 seconds and show a fallback
    const timeout = setTimeout(() => {
      setTimedOut(true);
    }, 60_000);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [isActivated, router]);

  // Detect when tier changes from the initial value
  React.useEffect(() => {
    if (currentTier !== null && currentTier !== initialTier && currentTier !== "free") {
      setIsActivated(true);
    }
  }, [currentTier, initialTier]);

  // Fire confetti when activated
  React.useEffect(() => {
    if (!isActivated || confettiFired.current) return;
    confettiFired.current = true;

    const end = Date.now() + 3 * 1000;
    const colors = resolvedTheme === "dark"
      ? ["#ffffff", "#e0e0e0", "#c0c0c0"]
      : ["#1a1a1a", "#333333", "#4d4d4d"];
    const frame = () => {
      if (Date.now() > end) return;
      confetti({ particleCount: 2, angle: 60, spread: 55, startVelocity: 60, origin: { x: 0, y: 0.5 }, colors });
      confetti({ particleCount: 2, angle: 120, spread: 55, startVelocity: 60, origin: { x: 1, y: 0.5 }, colors });
      requestAnimationFrame(frame);
    };
    frame();
  }, [isActivated, resolvedTheme]);

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      {isActivated ? (
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
              <IconCheck className="h-8 w-8" />
            </div>
            <CardTitle>{t("settings.checkoutSuccess.activated")}</CardTitle>
            <CardDescription>
              {t("settings.checkoutSuccess.processing")}
            </CardDescription>
            <Button className="w-full" onClick={() => router.push("/dashboard/settings/billing")}>
              {t("settings.checkoutSuccess.goToBilling")}
            </Button>
          </CardContent>
        </Card>
      ) : timedOut ? (
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400">
              <IconCheck className="h-8 w-8" />
            </div>
            <CardTitle>{t("settings.checkoutSuccess.almostReady")}</CardTitle>
            <CardDescription>
              {t("settings.checkoutSuccess.takingLonger")}
            </CardDescription>
            <Button className="w-full" onClick={() => router.push("/dashboard/settings/billing")}>
              {t("settings.checkoutSuccess.goToBilling")}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center space-y-4">
            <IconLoader2 className="mx-auto h-10 w-10 animate-spin text-muted-foreground" />
            <CardTitle>{t("settings.checkoutSuccess.processing")}</CardTitle>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
