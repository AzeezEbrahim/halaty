"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardFooter } from "@workspace/ui/components/card";
import { Badge } from "@workspace/ui/components/badge";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import {
  IconCheck,
  IconLoader2,
  IconArrowLeft,
} from "@tabler/icons-react";
import { cn } from "@workspace/ui/lib/utils";
import { cancelSubscription, uncancelSubscription } from "@/lib/actions/billing";
import type { Subscription } from "@/lib/queries/subscription";
import { useLocale } from "@/components/providers/locale-provider";
import { PlanCheckoutEmbed } from "@/components/billing/plan-checkout-embed";
import { usePlanPricing } from "@/lib/hooks/use-plan-pricing";
import { getDisplayPrice } from "@/lib/constants/pricing";
import { SaudiRiyalIcon } from "@workspace/ui/components/icons";

interface PlanSelectionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subscription: Subscription | null;
  userEmail?: string;
}

type BillingCycle = "monthly" | "yearly";
type ActionType =
  | "current"
  | "resume"
  | "subscribe"
  | "upgradeUnavailable"
  | "cancelToSwitch"
  | "waitForExpiry";

interface Plan {
  tier: "basic" | "family";
  name: string;
  description: string;
  monthly: number;
  yearly: number;
  features: string[];
  highlighted?: boolean;
}

function buildPlanFeatures(t: (key: string) => string): Record<"basic" | "family", string[]> {
  const f = "pricing.plans.features";
  return {
    basic: [
      `50 GB ${t(`${f}.storage`)}`,
      `500 ${t(`${f}.documents`)}`,
      `50 ${t(`${f}.medicalScans`)}`,
      `100 ${t(`${f}.voiceNotes`)}`,
      `${t(`${f}.aiOCR`)}: 500 ${t(`${f}.pagesMonth`)}`,
      `${t(`${f}.aiChat`)}: 150 ${t(`${f}.qMonth`)}`,
      `20 ${t(`${f}.caseStudies`)}`,
      `50 ${t(`${f}.shareLinks`)}`,
      `1 ${t(`${f}.profile`)}`,
    ],
    family: [
      `200 GB ${t(`${f}.storage`)}`,
      `5,000 ${t(`${f}.documents`)}`,
      `200 ${t(`${f}.medicalScans`)}`,
      `1,000 ${t(`${f}.voiceNotes`)}`,
      `${t(`${f}.aiOCR`)}: 2,000 ${t(`${f}.pagesMonth`)}`,
      `${t(`${f}.aiChat`)}: 500 ${t(`${f}.qMonth`)}`,
      `100 ${t(`${f}.caseStudies`)}`,
      `200 ${t(`${f}.shareLinks`)}`,
      `5 ${t(`${f}.profiles`)}`,
    ],
  };
}

function buildPlans(t: (key: string) => string): Plan[] {
  const features = buildPlanFeatures(t);
  return [
    {
      tier: "basic",
      name: t("pricing.tierNames.basic"),
      description: t("pricing.tierDescriptions.basic"),
      monthly: 49,
      yearly: 348,
      features: features.basic,
    },
    {
      tier: "family",
      name: t("pricing.tierNames.family"),
      description: t("pricing.tierDescriptions.family"),
      monthly: 99,
      yearly: 708,
      features: features.family,
      highlighted: true,
    },
  ];
}

// Trial stage: paid plan upgrades are temporarily locked. Flip to false to
// re-enable the full subscribe/upgrade checkout flow.
const UPGRADES_LOCKED = true;

const TIER_ORDER: Record<"free" | "basic" | "family", number> = {
  free: 0,
  basic: 1,
  family: 2,
};

function normalizeTier(value: string | null | undefined): "free" | "basic" | "family" {
  if (value === "basic" || value === "family") {
    return value;
  }

  return "free";
}

// Derive billing cycle from subscription period length
function deriveBillingCycle(subscription: Subscription | null): BillingCycle {
  if (!subscription?.current_period_start || !subscription?.current_period_end) {
    return "monthly";
  }
  const start = new Date(subscription.current_period_start);
  const end = new Date(subscription.current_period_end);
  const days = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return days > 60 ? "yearly" : "monthly";
}

type Step = "select" | "confirm" | "checkout";

export function PlanSelectionModal({
  open,
  onOpenChange,
  subscription,
  userEmail,
}: PlanSelectionModalProps) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const { getPrice } = usePlanPricing();

  const PLANS = React.useMemo(() => buildPlans(t), [t]);
  const isAr = locale === "ar";
  const currencySymbol = isAr
    ? <SaudiRiyalIcon className="inline h-[0.85em] w-[0.85em]" strokeWidth={2.5} />
    : "$";

  const currentTier = normalizeTier(subscription?.tier);
  const currentBillingCycle = deriveBillingCycle(subscription);
  const isCancelled = subscription?.status === "cancelled";
  const hasActiveSubscription = currentTier !== "free";
  const renewalDate = subscription?.current_period_end;

  const [billingCycle, setBillingCycle] = React.useState<BillingCycle>(currentBillingCycle);
  const [selectedPlan, setSelectedPlan] = React.useState<Plan | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [step, setStep] = React.useState<Step>("select");
  const [agreedToTerms, setAgreedToTerms] = React.useState(false);

  // Reset state when modal opens
  React.useEffect(() => {
    if (open) {
      setBillingCycle(currentBillingCycle);
      setSelectedPlan(null);
      setStep("select");
      setAgreedToTerms(false);
    }
  }, [open, currentBillingCycle]);

  const getPricingForCycle = (plan: Plan, cycle: BillingCycle) => {
    const pricingInfo = getPrice(plan.tier, cycle);
    const fallbackRenewalPrice = cycle === "monthly" ? plan.monthly : plan.yearly;

    return {
      initialPrice: pricingInfo?.initialPrice ?? 0,
      renewalPrice: pricingInfo?.renewalPrice ?? fallbackRenewalPrice,
      dueToday:
        pricingInfo ? pricingInfo.initialPrice + pricingInfo.renewalPrice : fallbackRenewalPrice,
    };
  };

  /** Format SAR amount for display in the user's locale currency (returns JSX) */
  const fmtPrice = (sarAmount: number) => {
    const price = getDisplayPrice(sarAmount, locale);
    return isAr
      ? <>{price} {currencySymbol}</>
      : <>{currencySymbol}{price}</>;
  };

  const isUpgradeChange = React.useCallback((plan: Plan) => {
    if (TIER_ORDER[plan.tier] > TIER_ORDER[currentTier]) {
      return true;
    }

    return plan.tier === currentTier &&
      currentBillingCycle === "monthly" &&
      billingCycle === "yearly";
  }, [billingCycle, currentBillingCycle, currentTier]);

  // Get action type for a plan
  const getActionType = (plan: Plan): ActionType => {
    const isSameTier = plan.tier === currentTier;
    const isSameCycle = billingCycle === currentBillingCycle;

    if (isSameTier && isSameCycle && !isCancelled) {
      return "current";
    }

    if (currentTier === "free") {
      return "subscribe";
    }

    if (isCancelled) {
      if (isSameTier && isSameCycle) {
        return "resume";
      }

      return "waitForExpiry";
    }

    if (isUpgradeChange(plan)) {
      return "upgradeUnavailable";
    }

    return "cancelToSwitch";
  };

  const handlePlanAction = (plan: Plan) => {
    const actionType = getActionType(plan);

    if (actionType === "current") {
      return;
    }

    setSelectedPlan(plan);
    setStep("confirm");
  };

  const handleConfirm = async () => {
    if (!selectedPlan) return;

    setIsSubmitting(true);
    try {
      const actionType = getActionType(selectedPlan);

      if (actionType === "resume") {
        const { success, error } = await uncancelSubscription();
        if (success) {
          toast.success(t("settings.changePlan.resumeSuccess"));
          onOpenChange(false);
          router.refresh();
          return;
        }
        toast.error(error ?? t("settings.changePlan.changeFailed"));
      } else if (actionType === "cancelToSwitch") {
        const { success, error } = await cancelSubscription();
        if (success) {
          toast.success(
            t("settings.changePlan.cancelToSwitchSuccess")
              .replace("{date}", formatPeriodEnd())
              .replace("{planName}", selectedPlan.name)
          );
          onOpenChange(false);
          router.refresh();
          return;
        }

        toast.error(error ?? t("settings.changePlan.changeFailed"));
      } else {
        if (actionType === "waitForExpiry" || actionType === "upgradeUnavailable") {
          return;
        }

        setStep("checkout");
      }
    } catch (error) {
      console.error("[PlanSelection] Error in handleConfirm:", error);
      toast.error(t("errors.generic"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatPeriodEnd = () => {
    if (!renewalDate) return "";
    const d = typeof renewalDate === "string" ? new Date(renewalDate) : renewalDate;
    return d.toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { month: "long", day: "numeric", year: "numeric" });
  };

  const getNextBillingDate = () => {
    const now = new Date();
    const next = new Date(now);
    if (billingCycle === "yearly") {
      next.setFullYear(next.getFullYear() + 1);
    } else {
      next.setMonth(next.getMonth() + 1);
    }
    return next.toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { month: "long", day: "numeric", year: "numeric" });
  };

  const [mounted, setMounted] = React.useState(false);
  const selectedPlanPricing = selectedPlan
    ? getPricingForCycle(selectedPlan, billingCycle)
    : { initialPrice: 0, renewalPrice: 0, dueToday: 0 };
  const selectedActionType = selectedPlan ? getActionType(selectedPlan) : null;
  const selectedPlanPrice = selectedPlanPricing.renewalPrice;
  const selectedPlanDueToday = selectedPlanPricing.dueToday;
  const currentPlanEndsOn = formatPeriodEnd();
  const isFuturePlanChange =
    selectedActionType === "cancelToSwitch" || selectedActionType === "waitForExpiry";
  const requiresTermsAgreement = selectedActionType === "subscribe";

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return (
    <>
      {open && createPortal(
        <>
          {/* Full-screen overlay */}
          <div className="fixed inset-0 z-[100] bg-background/80 backdrop-blur-sm">
            <div className="fixed inset-0 overflow-y-auto">
              <div className="flex min-h-full flex-col">
                {/* Back button */}
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (step === "checkout") {
                      setStep("confirm");
                    } else if (step === "confirm") {
                      setStep("select");
                      setSelectedPlan(null);
                    } else {
                      onOpenChange(false);
                    }
                  }}
                  className="fixed top-4 start-4 z-10 gap-2"
                >
                  <IconArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
                  {t("common.back")}
                </Button>

                {/* Content */}
                <div className="flex-1 py-8 sm:py-12 px-6">
                  <div className="mx-auto max-w-5xl space-y-8">

                    {step === "select" ? (
                      <>
                        {/* Title */}
                        <div className="text-center space-y-2">
                          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                            {hasActiveSubscription ? t("settings.changePlan.title") : t("settings.changePlan.choosePlan")}
                          </h2>
                          <p className="text-muted-foreground">
                            {hasActiveSubscription
                              ? t("settings.changePlan.subtitle")
                              : t("settings.changePlan.selectPlan")}
                          </p>
                        </div>

                        {/* Billing Cycle Toggle */}
                        <div className="flex justify-center">
                          <div className="inline-flex items-center rounded-lg border p-1 bg-muted/50">
                            <button
                              onClick={() => setBillingCycle("monthly")}
                              className={cn(
                                "px-4 py-2 text-sm font-medium rounded-md transition-colors",
                                billingCycle === "monthly"
                                  ? "bg-background shadow-sm text-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {t("settings.changePlan.monthly")}
                            </button>
                            <button
                              onClick={() => setBillingCycle("yearly")}
                              className={cn(
                                "px-4 py-2 text-sm font-medium rounded-md transition-colors flex items-center gap-2",
                                billingCycle === "yearly"
                                  ? "bg-background shadow-sm text-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {t("settings.changePlan.yearly")}
                              <Badge variant="secondary" className="text-xs">
                                -40%
                              </Badge>
                            </button>
                          </div>
                        </div>

                        {/* Plan Cards - 2 variants */}
                        <div className="grid gap-6 md:grid-cols-2 max-w-3xl mx-auto">
                          {PLANS.map((plan) => {
                            const actionType = getActionType(plan);
                            const isCurrentPlan = actionType === "current";
                            const price = getPricingForCycle(plan, billingCycle).renewalPrice;

                            return (
                              <Card
                                key={plan.tier}
                                className={cn(
                                  "relative flex flex-col transition-all",
                                  !UPGRADES_LOCKED && "cursor-pointer hover:border-primary/50 hover:shadow-md hover:-translate-y-0.5",
                                  plan.highlighted && "border-primary/50",
                                  isCurrentPlan && "ring-2 ring-primary"
                                )}
                                onClick={() => !UPGRADES_LOCKED && !isCurrentPlan && handlePlanAction(plan)}
                              >
                                {plan.highlighted && (
                                  <Badge className="absolute -top-2.5 start-4" variant="default">
                                    {t("pricing.labels.popular")}
                                  </Badge>
                                )}
                                <CardContent className="pt-6 flex-1">
                                  {/* Plan header */}
                                  <div className="flex items-start justify-between mb-3">
                                    <div>
                                      <h3 className="font-semibold text-lg">{plan.name}</h3>
                                      <p className="text-sm text-muted-foreground">{plan.description}</p>
                                    </div>
                                    {isCurrentPlan && (
                                      <Badge variant="secondary" className="text-xs">
                                        {t("settings.changePlan.current")}
                                      </Badge>
                                    )}
                                  </div>

                                  {/* Price */}
                                  <div className="mb-4">
                                    <div className="flex items-baseline gap-1">
                                      <span className="text-3xl font-bold">{getDisplayPrice(price, locale)}</span>
                                      <span className="text-sm text-muted-foreground">
                                        {currencySymbol}/{billingCycle === "monthly" ? t("settings.changePlan.mo") : t("settings.changePlan.yr")}
                                      </span>
                                    </div>
                                    {billingCycle === "yearly" && (
                                      <p className="text-xs text-muted-foreground mt-1">
                                        {fmtPrice(Math.round(price / 12))}/{t("settings.changePlan.mo")}
                                      </p>
                                    )}
                                  </div>

                                  {/* Features */}
                                  <ul className="space-y-2 text-sm">
                                    {plan.features.map((feature, i) => (
                                      <li key={i} className="flex items-center gap-2">
                                        <IconCheck className="h-4 w-4 text-primary shrink-0" />
                                        <span className="text-muted-foreground">{feature}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </CardContent>

                                {/* Action Button */}
                                <CardFooter className="pt-0">
                                  {UPGRADES_LOCKED && !isCurrentPlan ? (
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          className="w-full cursor-not-allowed opacity-50"
                                          size="lg"
                                          variant="default"
                                          aria-disabled
                                          onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                          }}
                                        >
                                          {actionType === "resume" && t("settings.changePlan.resumePlanButton")}
                                          {actionType === "subscribe" && t("settings.changePlan.subscribe")}
                                          {actionType === "upgradeUnavailable" && t("settings.changePlan.upgradeUnavailableAction")}
                                          {actionType === "cancelToSwitch" && t("settings.changePlan.changeAfterCurrentTerm")}
                                          {actionType === "waitForExpiry" && t("settings.changePlan.waitForExpiry")}
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent className="z-[110] max-w-64 text-center">
                                        <p className="font-semibold">
                                          {t("settings.changePlan.trialNoticeTitle")}
                                        </p>
                                        <p className="mt-1 text-muted-foreground">
                                          {t("settings.changePlan.trialNotice")}
                                        </p>
                                      </TooltipContent>
                                    </Tooltip>
                                  ) : (
                                    <Button
                                      className="w-full"
                                      size="lg"
                                      variant={isCurrentPlan ? "outline" : "default"}
                                      disabled={isCurrentPlan}
                                      onClick={() => handlePlanAction(plan)}
                                    >
                                      {actionType === "current" && t("settings.changePlan.current")}
                                      {actionType === "resume" && t("settings.changePlan.resumePlanButton")}
                                      {actionType === "subscribe" && t("settings.changePlan.subscribe")}
                                      {actionType === "upgradeUnavailable" && t("settings.changePlan.upgradeUnavailableAction")}
                                      {actionType === "cancelToSwitch" && t("settings.changePlan.changeAfterCurrentTerm")}
                                      {actionType === "waitForExpiry" && t("settings.changePlan.waitForExpiry")}
                                    </Button>
                                  )}
                                </CardFooter>
                              </Card>
                            );
                          })}
                        </div>
                      </>
                    ) : step === "confirm" ? (
                      /* Confirm Step - Order Details */
                      <div className="max-w-lg mx-auto space-y-6">
                        {/* Title */}
                        <div className="text-center">
                          <h2 className="text-2xl font-semibold tracking-tight">
                            {t("settings.changePlan.orderDetails")}
                          </h2>
                        </div>

                        {/* Plan Change Summary Card */}
                        <Card className="relative flex flex-col">
                          <CardContent className="pt-6">
                            {/* Horizontal layout */}
                            <div className="flex items-center justify-between gap-4">
                              {/* Current Plan */}
                              <div className="flex-1 text-center">
                                <p className="text-xs text-muted-foreground mb-1">{t("settings.changePlan.currentCycle")}</p>
                                <p className="font-medium">
                                  {hasActiveSubscription
                                    ? `${currentTier.charAt(0).toUpperCase() + currentTier.slice(1)}`
                                    : t("billing.plans.free")}
                                </p>
                                {hasActiveSubscription && (
                                  <p className="text-xs text-muted-foreground">{formatPeriodEnd()}</p>
                                )}
                              </div>

                              {/* Arrow */}
                              <div className="shrink-0">
                                <svg className="h-5 w-5 text-muted-foreground rtl:scale-x-[-1]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                                </svg>
                              </div>

                              {/* New Plan */}
                              <div className="flex-1 text-center">
                                <p className="text-xs text-muted-foreground mb-1">{t("settings.changePlan.nextCycle")}</p>
                                <p className="font-medium">{selectedPlan?.name}</p>
                                <p className="text-sm font-bold text-primary">
                                  {fmtPrice(selectedPlanPrice)}/{billingCycle === "monthly" ? t("settings.changePlan.mo") : t("settings.changePlan.yr")}
                                </p>
                              </div>
                            </div>
                            {selectedPlan && (
                              <div className="mt-5 space-y-3 rounded-lg border bg-muted/30 p-4">
                                {selectedActionType === "subscribe" ? (
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-muted-foreground">{t("settings.changePlan.dueToday")}</span>
                                    <span className="font-medium">{fmtPrice(selectedPlanDueToday)}</span>
                                  </div>
                                ) : selectedActionType === "upgradeUnavailable" ? (
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-muted-foreground">{t("settings.changePlan.upgradeTiming")}</span>
                                    <span className="font-medium">{t("settings.changePlan.upgradeUnavailableValue")}</span>
                                  </div>
                                ) : isFuturePlanChange ? (
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-muted-foreground">{t("settings.changePlan.noChargeToday")}</span>
                                    <span className="font-medium">{fmtPrice(0)}</span>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-muted-foreground">{t("settings.changePlan.nextBillingCycle")}</span>
                                    <span className="font-medium">
                                      {currentPlanEndsOn}
                                    </span>
                                  </div>
                                )}
                                {selectedActionType === "subscribe" && (
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-muted-foreground">{t("settings.changePlan.renewsAt")}</span>
                                    <span className="font-medium">
                                      {fmtPrice(selectedPlanPrice)}/{billingCycle === "monthly" ? t("settings.changePlan.mo") : t("settings.changePlan.yr")}
                                    </span>
                                  </div>
                                )}
                                <div className="flex items-center justify-between text-sm">
                                    <span className="text-muted-foreground">
                                    {selectedActionType === "upgradeUnavailable"
                                      ? t("settings.changePlan.currentCycle")
                                      : isFuturePlanChange
                                      ? t("settings.changePlan.currentCycle")
                                      : t("settings.changePlan.nextBillingCycle")}
                                  </span>
                                  <span className="font-medium">
                                    {selectedActionType === "upgradeUnavailable"
                                      ? currentPlanEndsOn
                                      : isFuturePlanChange
                                        ? currentPlanEndsOn
                                        : getNextBillingDate()}
                                  </span>
                                </div>
                              </div>
                            )}
                          </CardContent>
                        </Card>

                        {/* Note */}
                        {selectedPlan && (
                          <p className="text-sm text-center text-muted-foreground">
                            {selectedActionType === "cancelToSwitch"
                              ? t("settings.changePlan.cancelToSwitchNote")
                                  .replace("{date}", currentPlanEndsOn)
                                  .replace("{planName}", selectedPlan.name)
                                  .replace("{cycle}", billingCycle === "monthly" ? t("settings.changePlan.monthly").toLowerCase() : t("settings.changePlan.yearly").toLowerCase())
                              : selectedActionType === "upgradeUnavailable"
                                ? t("settings.changePlan.upgradeUnavailableNote")
                                    .replace("{planName}", selectedPlan.name)
                                    .replace("{cycle}", billingCycle === "monthly" ? t("settings.changePlan.monthly").toLowerCase() : t("settings.changePlan.yearly").toLowerCase())
                              : selectedActionType === "waitForExpiry"
                                ? t("settings.changePlan.waitForExpiryNote")
                                    .replace("{date}", currentPlanEndsOn)
                                    .replace("{planName}", selectedPlan.name)
                                    .replace("{cycle}", billingCycle === "monthly" ? t("settings.changePlan.monthly").toLowerCase() : t("settings.changePlan.yearly").toLowerCase())
                                : selectedActionType === "resume"
                                ? t("settings.changePlan.resumeNote").replace("{date}", currentPlanEndsOn)
                                : t("settings.changePlan.subscribeNote")
                                    .replace("{planName}", selectedPlan.name)
                                    .replace("{cycle}", billingCycle === "monthly" ? t("settings.changePlan.monthly").toLowerCase() : t("settings.changePlan.yearly").toLowerCase())}
                          </p>
                        )}

                        {/* Confirm Button */}
                        <Button
                          size="lg"
                          disabled={
                            isSubmitting ||
                            selectedActionType === "upgradeUnavailable" ||
                            selectedActionType === "waitForExpiry" ||
                            (requiresTermsAgreement && !agreedToTerms)
                          }
                          onClick={handleConfirm}
                          className="w-full"
                        >
                          {isSubmitting && <IconLoader2 className="me-2 h-4 w-4 animate-spin" />}
                          {selectedActionType === "resume"
                            ? t("settings.changePlan.resumePlanButton")
                            : selectedActionType === "upgradeUnavailable"
                              ? t("settings.changePlan.upgradeUnavailableAction")
                            : selectedActionType === "cancelToSwitch"
                              ? t("settings.changePlan.cancelCurrentPlan")
                              : selectedActionType === "waitForExpiry"
                                ? t("settings.changePlan.waitForExpiry")
                              : t("settings.changePlan.confirmPlan").replace("{planName}", selectedPlan?.name ?? "")}
                        </Button>

                        {/* Terms Agreement - Below button */}
                        {selectedPlan && requiresTermsAgreement && (
                          <label
                            htmlFor="terms"
                            className={cn(
                              "flex items-start gap-3 cursor-pointer p-3 rounded-lg border transition-colors",
                              !agreedToTerms && "border-primary/50 bg-primary/5"
                            )}
                          >
                            <Checkbox
                              id="terms"
                              checked={agreedToTerms}
                              onCheckedChange={(checked) => setAgreedToTerms(checked as boolean)}
                              className="mt-0.5 h-5 w-5 shrink-0 border-2"
                            />
                            <div className="text-sm text-muted-foreground leading-relaxed">
                              {t("settings.changePlan.termsAgreement").replace("{cycle}", billingCycle === "monthly" ? t("settings.changePlan.monthly").toLowerCase() : t("settings.changePlan.yearly").toLowerCase())}
                              {" "}
                              <Link
                                href="/terms"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary underline underline-offset-4"
                                onClick={(event) => event.stopPropagation()}
                              >
                                {t("settings.changePlan.terms")}
                              </Link>
                              {t("settings.changePlan.cancelAnytime")}
                            </div>
                          </label>
                        )}
                      </div>
                    ) : step === "checkout" ? (
                      /* Checkout Step */
                      <div className="max-w-2xl mx-auto">
                        <div className="text-center mb-6">
                          <h2 className="text-2xl font-semibold tracking-tight">
                            {t("settings.changePlan.openWhopCheckout")}
                          </h2>
                          <p className="mt-2 text-sm text-muted-foreground">
                            {t("settings.changePlan.redirectingToWhop")}
                          </p>
                        </div>
                        {selectedPlan && (
                          <div className="space-y-4">
                            <Card>
                              <CardContent className="pt-6">
                                <div className="space-y-3">
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-muted-foreground">{t("settings.changePlan.dueToday")}</span>
                                    <span className="font-medium">{fmtPrice(selectedPlanDueToday)}</span>
                                  </div>
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-muted-foreground">{t("settings.changePlan.renewsAt")}</span>
                                    <span className="font-medium">
                                      {fmtPrice(selectedPlanPrice)}/{billingCycle === "monthly" ? t("settings.changePlan.mo") : t("settings.changePlan.yr")}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-sm">
                                    <span className="text-muted-foreground">{t("settings.changePlan.nextBillingCycle")}</span>
                                    <span className="font-medium">{getNextBillingDate()}</span>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                            <div className="bg-card rounded-lg border shadow-sm">
                              <PlanCheckoutEmbed
                                tier={selectedPlan.tier}
                                billingCycle={billingCycle}
                                userEmail={userEmail}
                                onComplete={() => {
                                  onOpenChange(false);
                                  router.push("/dashboard/settings/billing/success");
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>,
        document.body
      )}
    </>
  );
}
