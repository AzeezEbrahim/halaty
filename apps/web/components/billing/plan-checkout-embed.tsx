"use client";

import * as React from "react";
import { IconLoader2 } from "@tabler/icons-react";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { createCheckoutSession } from "@/lib/actions/billing";
import type { SubscriptionTier } from "@/lib/constants/pricing";
import { useLocale } from "@/components/providers/locale-provider";
import { EmbeddedCheckout } from "@/components/billing/embedded-checkout";

type BillingCycle = "monthly" | "yearly";

interface PlanCheckoutEmbedProps {
  tier: SubscriptionTier;
  billingCycle: BillingCycle;
  userEmail?: string;
  onComplete?: (sessionId: string, receiptId?: string) => void;
}

export function PlanCheckoutEmbed({
  tier,
  billingCycle,
  userEmail,
  onComplete,
}: PlanCheckoutEmbedProps) {
  const { t } = useLocale();
  const [checkoutId, setCheckoutId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const returnUrl = React.useMemo(() => {
    if (typeof window === "undefined") {
      return "";
    }

    return `${window.location.origin}/dashboard/settings/billing/success`;
  }, []);

  React.useEffect(() => {
    let cancelled = false;

    setCheckoutId(null);
    setError(null);

    if (tier === "free") {
      setError("Free plans do not require checkout");
      return () => {
        cancelled = true;
      };
    }

    createCheckoutSession(tier, billingCycle)
      .then((result) => {
        if (cancelled) {
          return;
        }

        if (result.checkoutId) {
          setCheckoutId(result.checkoutId);
          return;
        }

        setError(result.error ?? "Failed to prepare checkout");
      })
      .catch((err) => {
        if (cancelled) {
          return;
        }

        setError(err instanceof Error ? err.message : "Failed to prepare checkout");
      });

    return () => {
      cancelled = true;
    };
  }, [tier, billingCycle]);

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  if (!checkoutId || !returnUrl) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 text-center">
        <IconLoader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        <p className="max-w-sm text-sm text-muted-foreground">
          {t("settings.changePlan.redirectingToWhop")}
        </p>
      </div>
    );
  }

  return (
    <div>
      <EmbeddedCheckout
        sessionId={checkoutId}
        returnUrl={returnUrl}
        prefillEmail={userEmail}
        onComplete={(sessionId, receiptId) => {
          onComplete?.(sessionId, receiptId);
        }}
      />
    </div>
  );
}
