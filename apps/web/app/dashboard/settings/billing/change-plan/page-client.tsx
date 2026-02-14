"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent } from "@workspace/ui/components/card";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Badge } from "@workspace/ui/components/badge";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCalendar,
  IconLoader2,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { getCheckoutUrl, cancelSubscription, updateSubscriptionProduct, uncancelSubscription } from "@/lib/actions/polar";
import type { Subscription } from "@/lib/queries/subscription";
import { useLocale } from "@/components/providers/locale-provider";

interface ChangePlanPageClientProps {
  subscription: Subscription | null;
}

type BillingCycle = "monthly" | "yearly";
type PlanTier = "free" | "basic" | "family";

interface Plan {
  tier: PlanTier;
  name: string;
  description: string;
  monthly: number;
  yearly: number;
}

const PLANS: Plan[] = [
  {
    tier: "basic",
    name: "Basic",
    description: "For individuals",
    monthly: 49,
    yearly: 348,
  },
  {
    tier: "family",
    name: "Family",
    description: "For the whole family",
    monthly: 99,
    yearly: 708,
  },
];

const DEFAULT_PLAN: Plan = {
  tier: "basic",
  name: "Basic",
  description: "For individuals",
  monthly: 49,
  yearly: 348,
};

// Derive billing cycle from subscription period length
function deriveBillingCycle(subscription: Subscription | null): BillingCycle {
  if (!subscription?.current_period_start || !subscription?.current_period_end) {
    return "monthly";
  }
  const start = new Date(subscription.current_period_start);
  const end = new Date(subscription.current_period_end);
  const days = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  // If period is > 60 days, assume yearly
  return days > 60 ? "yearly" : "monthly";
}

export function ChangePlanPageClient({ subscription }: ChangePlanPageClientProps) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const currentTier = (subscription?.tier ?? "free") as PlanTier;
  const currentPlan = PLANS.find((p) => p.tier === currentTier);
  const currentBillingCycle = deriveBillingCycle(subscription);

  // Default to basic if on free plan
  const initialTier = currentTier === "free" ? "basic" : currentTier;
  const [selectedTier, setSelectedTier] = React.useState<PlanTier>(initialTier);
  const [billingCycle, setBillingCycle] = React.useState<BillingCycle>(currentBillingCycle);
  const [agreedToTerms, setAgreedToTerms] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const selectedPlan = PLANS.find((p) => p.tier === selectedTier) ?? DEFAULT_PLAN;
  const selectedIndex = PLANS.findIndex((p) => p.tier === selectedTier);
  const currentIndex = PLANS.findIndex((p) => p.tier === currentTier);
  // Free users are always upgrading, otherwise compare indices
  const isFromFreePlan = currentTier === "free";
  const isCancelled = subscription?.status === "cancelled";
  const hasActiveSubscription = !isFromFreePlan;
  const isTierDowngrade = !isFromFreePlan && selectedIndex < currentIndex;
  // Yearly → monthly is always a downgrade (would trigger proration credit)
  const isBillingCycleDowngrade = !isFromFreePlan && currentBillingCycle === "yearly" && billingCycle === "monthly";
  const isDowngrade = isTierDowngrade || isBillingCycleDowngrade;
  const isSameTier = selectedTier === currentTier;
  const renewalDate = subscription?.current_period_end;

  const yearlySavings = selectedPlan.monthly > 0
    ? Math.round(((selectedPlan.monthly * 12 - selectedPlan.yearly) / (selectedPlan.monthly * 12)) * 100)
    : 0;

  // Detect if user has made any changes (tier or billing cycle), or wants to resume cancelled plan
  const hasTierChange = selectedTier !== currentTier;
  const hasBillingCycleChange = billingCycle !== currentBillingCycle;
  const wantsResume = isCancelled && isSameTier;
  const hasChanges = hasTierChange || hasBillingCycleChange || wantsResume;

  const handleConfirm = async () => {
    if (!agreedToTerms) return;

    setIsSubmitting(true);
    try {
      if (isCancelled && isSameTier) {
        // Cancelled + same tier: resume (uncancel) the subscription
        const { success, error } = await uncancelSubscription();
        if (success) {
          toast.success(t("settings.changePlan.resumeSuccess"));
          router.push("/dashboard/settings/billing");
          return;
        }
        toast.error(error ?? t("settings.changePlan.changeFailed"));
      } else if (isDowngrade) {
        // Downgrades (tier or yearly→monthly): cancel current subscription at period end
        const { success, error } = await cancelSubscription();
        if (success) {
          toast.success(t("settings.changePlan.downgradeSuccess").replace("{planName}", selectedPlan.name).replace("{date}", formatPeriodEnd()));
          router.push("/dashboard/settings/billing");
          return;
        }
        toast.error(error ?? t("settings.changePlan.changeFailed"));
      } else if (hasActiveSubscription && !isCancelled) {
        // Active subscriber: upgrade via Polar admin API with immediate invoice
        // We don't use the Customer Portal here because it allows downgrades with refunds
        const { success, error } = await updateSubscriptionProduct(selectedTier, billingCycle);
        if (success) {
          toast.success(t("settings.changePlan.upgradeSuccess").replace("{planName}", selectedPlan.name));
          router.push("/dashboard/settings/billing");
          return;
        }
        toast.error(error ?? t("settings.changePlan.changeFailed"));
      } else {
        // Free → paid or cancelled → new plan: go through Polar checkout
        const { url, error } = await getCheckoutUrl(selectedTier, billingCycle);
        if (url) {
          window.location.href = url;
          return;
        }
        toast.error(error ?? t("settings.changePlan.changeFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatPeriodEnd = () => {
    if (!renewalDate) return t("settings.changePlan.nextBillingCycle");
    const d = typeof renewalDate === "string" ? new Date(renewalDate) : renewalDate;
    return d.toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { month: "long", day: "numeric", year: "numeric" });
  };

  const billingCycleLabel = billingCycle === "monthly" ? t("settings.changePlan.monthly").toLowerCase() : t("settings.changePlan.yearly").toLowerCase();
  const pageTitle = isCancelled && isSameTier
    ? t("settings.changePlan.resumePlanTitle")
    : isDowngrade
      ? isSameTier
        ? t("settings.changePlan.switchBilling").replace("{cycle}", billingCycleLabel)
        : t("settings.changePlan.switchPlan").replace("{planName}", selectedPlan.name)
      : isSameTier
        ? t("settings.changePlan.switchBilling").replace("{cycle}", billingCycleLabel)
        : t("settings.changePlan.upgradePlan").replace("{planName}", selectedPlan.name);

  return (
    <div className="space-y-6">
      {/* Header with back button */}
      <div className="flex items-center gap-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.back()}
        >
          <IconArrowLeft className="h-5 w-5 rtl:-scale-x-100" />
        </Button>
        <h2 className="text-2xl font-semibold tracking-tight">{pageTitle}</h2>
      </div>

      {/* Billing Cycle Toggle */}
      {selectedTier !== "free" && (
        <div className="flex gap-3">
          <button
            onClick={() => setBillingCycle("monthly")}
            className={cn(
              "flex-1 rounded-lg border-2 p-4 text-start transition-colors",
              billingCycle === "monthly"
                ? "border-primary bg-primary/5"
                : "border-muted hover:border-muted-foreground/50"
            )}
          >
            <div className="flex items-center gap-2">
              <div
                className={cn(
                  "h-4 w-4 rounded-full border-2",
                  billingCycle === "monthly"
                    ? "border-primary bg-primary"
                    : "border-muted-foreground"
                )}
              />
              <span className="font-medium">{t("settings.changePlan.monthly")}</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("settings.changePlan.sarMonth").replace("{price}", String(selectedPlan.monthly))}
            </p>
          </button>
          <button
            onClick={() => setBillingCycle("yearly")}
            className={cn(
              "flex-1 rounded-lg border-2 p-4 text-start transition-colors relative",
              billingCycle === "yearly"
                ? "border-primary bg-primary/5"
                : "border-muted hover:border-muted-foreground/50"
            )}
          >
            {yearlySavings > 0 && (
              <Badge className="absolute -top-2 end-2" variant="secondary">
                {t("settings.changePlan.save").replace("{percent}", String(yearlySavings))}
              </Badge>
            )}
            <div className="flex items-center gap-2">
              <div
                className={cn(
                  "h-4 w-4 rounded-full border-2",
                  billingCycle === "yearly"
                    ? "border-primary bg-primary"
                    : "border-muted-foreground"
                )}
              />
              <span className="font-medium">{t("settings.changePlan.yearly")}</span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("settings.changePlan.sarYear").replace("{price}", String(selectedPlan.yearly))}
            </p>
          </button>
        </div>
      )}

      {/* Plan Selection */}
      <div className="space-y-3">
        {PLANS.map((plan) => (
          <button
            key={plan.tier}
            onClick={() => setSelectedTier(plan.tier)}
            className={cn(
              "w-full rounded-lg border-2 p-4 text-start transition-colors",
              selectedTier === plan.tier
                ? "border-primary bg-primary/5"
                : "border-muted hover:border-muted-foreground/50",
              plan.tier === currentTier && billingCycle === currentBillingCycle && "ring-1 ring-muted-foreground/20"
            )}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "h-5 w-5 rounded-full border-2 flex items-center justify-center",
                    selectedTier === plan.tier
                      ? "border-primary bg-primary"
                      : "border-muted-foreground"
                  )}
                >
                  {selectedTier === plan.tier && (
                    <div className="h-2 w-2 rounded-full bg-primary-foreground" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{plan.name}</span>
                    {plan.tier === currentTier && billingCycle === currentBillingCycle && (
                      <Badge variant={isCancelled ? "destructive" : "outline"} className="text-xs">
                        {isCancelled ? t("settings.changePlan.cancelling") : t("settings.changePlan.current")}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {plan.tier === "basic" ? t("settings.changePlan.forIndividuals") : t("settings.changePlan.forFamily")}
                  </p>
                </div>
              </div>
              <div className="text-end">
                <p className="font-medium">
                  {plan.tier === "free"
                    ? t("settings.changePlan.free")
                    : t("settings.changePlan.sarPrice").replace("{price}", String(billingCycle === "monthly" ? plan.monthly : plan.yearly))}
                </p>
                {plan.tier !== "free" && (
                  <p className="text-xs text-muted-foreground">
                    {billingCycle === "monthly" ? t("settings.changePlan.perMonth") : t("settings.changePlan.perYear")}
                  </p>
                )}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Order Details, Change Info, and Confirm - only when changes made */}
      {hasChanges && (
        <>
          {/* Order Details - hide for resume (same plan → same plan is redundant) */}
          {!(isCancelled && isSameTier) && (
            <Card>
              <CardContent className="pt-6">
                <h3 className="font-semibold mb-4">{t("settings.changePlan.orderDetails")}</h3>
                <div className="flex items-center justify-between text-sm">
                  <div>
                    <p className="text-muted-foreground">{t("settings.changePlan.current")}</p>
                    <p className="font-medium">{currentPlan?.name ?? t("settings.changePlan.free")} {t("settings.changePlan.plan")}</p>
                    {currentTier !== "free" && (
                      <p className="text-xs text-muted-foreground">
                        {currentBillingCycle === "monthly" ? t("settings.changePlan.monthly") : t("settings.changePlan.yearly")}
                      </p>
                    )}
                  </div>
                  <IconArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
                  <div className="text-end">
                    <p className="text-muted-foreground">{t("settings.changePlan.new")}</p>
                    <p className="font-medium">{selectedPlan.name} {t("settings.changePlan.plan")}</p>
                    <p className="text-xs text-muted-foreground">
                      {billingCycle === "monthly" ? t("settings.changePlan.monthly") : t("settings.changePlan.yearly")}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Change Info */}
          <div className="flex items-start gap-3 rounded-lg border p-4">
            <IconCalendar className="h-5 w-5 text-muted-foreground mt-0.5" />
            <p className="text-sm text-muted-foreground">
              {(() => {
                const price = billingCycle === "monthly" ? selectedPlan.monthly : selectedPlan.yearly;
                if (isCancelled && isSameTier) {
                  return t("settings.changePlan.resumeInfo").replace("{date}", formatPeriodEnd());
                }
                if (isDowngrade && isBillingCycleDowngrade && isSameTier) {
                  return t("settings.changePlan.yearlyToMonthlyInfo").replace("{date}", formatPeriodEnd());
                }
                if (isDowngrade) {
                  return t("settings.changePlan.downgradeInfo").replace("{planName}", selectedPlan.name).replace("{date}", formatPeriodEnd());
                }
                if (hasActiveSubscription && !isCancelled) {
                  return t("settings.changePlan.upgradeNowInfo").replace("{planName}", selectedPlan.name);
                }
                return t("settings.changePlan.upgradeInfo").replace("{price}", String(price)).replace("{planName}", selectedPlan.name);
              })()}
            </p>
          </div>

          {/* Confirm Button */}
          <Button
            className="w-full"
            size="lg"
            disabled={!agreedToTerms || isSubmitting}
            onClick={handleConfirm}
          >
            {isSubmitting && <IconLoader2 className="me-2 h-4 w-4 animate-spin" />}
            {isCancelled && isSameTier
              ? t("settings.changePlan.resumePlanButton")
              : t("settings.changePlan.confirmPlan").replace("{planName}", selectedPlan.name)}
          </Button>

          {/* Terms Agreement */}
          <div className="flex items-start gap-3">
            <Checkbox
              id="terms"
              checked={agreedToTerms}
              onCheckedChange={(checked) => setAgreedToTerms(checked === true)}
            />
            <p className="text-sm text-muted-foreground leading-relaxed">
              {isDowngrade
                ? <>{t("settings.changePlan.downgradeTerms")}{" "}
                    <Link href="/terms" className="underline hover:text-foreground">
                      {t("settings.changePlan.terms")}
                    </Link>
                    {t("settings.changePlan.cancelAnytime")}
                  </>
                : <>{t("settings.changePlan.termsAgreement").replace("{cycle}", billingCycle === "monthly" ? t("settings.changePlan.monthly").toLowerCase() : t("settings.changePlan.yearly").toLowerCase())}{" "}
                    <Link href="/terms" className="underline hover:text-foreground">
                      {t("settings.changePlan.terms")}
                    </Link>
                    {t("settings.changePlan.cancelAnytime")}
                  </>
              }
            </p>
          </div>
        </>
      )}
    </div>
  );
}
