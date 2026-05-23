"use client";

import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import { IconCrown, IconFileInvoice, IconLoader2 } from "@tabler/icons-react";
import { cancelSubscription, uncancelSubscription } from "@/lib/actions/billing";
import type { BillingDocumentListItem } from "@/lib/billing-documents";
import type { Subscription } from "@/lib/queries/subscription";
import { TIER_PRICING, formatPrice, type SubscriptionTier } from "@/lib/constants/pricing";
import { useLocale } from "@/components/providers/locale-provider";
import { InvoicesDataTable } from "@/components/billing/invoices-data-table";
import { PlanSelectionModal } from "@/components/billing/plan-selection-modal";

interface BillingPageClientProps {
  subscription: Subscription | null;
  userEmail?: string;
  checkoutError?: string;
  openPlanModal?: boolean;
}

interface PlanDetail {
  name: string;
  description: string;
  price: string;
}

function usePlanDetails(t: (key: string) => string, locale: string): { plans: Record<string, PlanDetail>; defaultPlan: PlanDetail } {
  return React.useMemo(() => {
    const plans: Record<string, PlanDetail> = Object.fromEntries(
      (Object.entries(TIER_PRICING) as [SubscriptionTier, typeof TIER_PRICING.free][]).map(
        ([tier, info]) => [
          tier,
          {
            name: t(`billing.plans.${tier}`),
            description: t(`billing.planDescriptions.${tier}`),
            price: info.pricing.monthly === 0 ? t("billing.free") : formatPrice(info.pricing.monthly, "month", locale),
          },
        ]
      )
    );
    const defaultPlan: PlanDetail = plans.free ?? {
      name: t("billing.plans.free"),
      description: t("billing.planDescriptions.free"),
      price: t("billing.free"),
    };
    return { plans, defaultPlan };
  }, [t, locale]);
}

function formatDate(date: Date | string | null, locale: string = "en"): string {
  if (!date) return "N/A";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", { calendar: "gregory",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function BillingPageClient({ subscription, userEmail, checkoutError, openPlanModal }: BillingPageClientProps) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { plans: PLAN_DETAILS, defaultPlan: DEFAULT_PLAN } = usePlanDetails(t, locale);
  const [isUpdating, setIsUpdating] = React.useState(false);
  const [isResuming, setIsResuming] = React.useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false);
  const [invoices, setInvoices] = React.useState<BillingDocumentListItem[]>([]);
  const [invoicesLoading, setInvoicesLoading] = React.useState(false);
  const [planModalOpen, setPlanModalOpen] = React.useState(false);

  const currentTier = subscription?.tier ?? "free";
  const isCancelled = subscription?.status === "cancelled";
  const planDetails = PLAN_DETAILS[currentTier] ?? DEFAULT_PLAN;
  const renewalDate = subscription?.current_period_end;

  // Open plan modal if requested via URL param
  React.useEffect(() => {
    if (openPlanModal) {
      setPlanModalOpen(true);
      // Clear the URL param so refresh doesn't re-open the modal
      router.replace(pathname);
    }
  }, [openPlanModal, router, pathname]);

  // Handle modal close - clear URL param if present
  const handlePlanModalOpenChange = (open: boolean) => {
    setPlanModalOpen(open);
    if (!open && openPlanModal) {
      // Clear the URL param when closing
      router.replace(pathname);
    }
  };

  // Fetch invoices for paid users
  React.useEffect(() => {
    if (currentTier === "free") {
      setInvoices([]);
      return;
    }

    setInvoicesLoading(true);
    fetch("/api/billing/invoices")
      .then((r) => r.json())
      .then((data) => {
        setInvoices(data.invoices ?? []);
      })
      .catch(() => {
        // Silently fail - invoices are optional
      })
      .finally(() => setInvoicesLoading(false));
  }, [currentTier]);

  // Show checkout error from redirect
  React.useEffect(() => {
    if (checkoutError) {
      toast.error(checkoutError);
    }
  }, [checkoutError]);

  const handleCancelPlan = async () => {
    if (currentTier === "free") return;

    setIsUpdating(true);
    try {
      const { success, error } = await cancelSubscription();
      if (success) {
        toast.success(t("settings.billingPage.cancelSuccess"));
        setCancelDialogOpen(false);
        router.refresh();
        return;
      }
      toast.error(error ?? t("settings.billingPage.cancelFailed"));
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsUpdating(false);
    }
  };

  const handleResumePlan = async () => {
    setIsResuming(true);
    try {
      const { success, error } = await uncancelSubscription();
      if (success) {
        toast.success(t("settings.billingPage.resumeSuccess"));
        router.refresh();
        return;
      }
      toast.error(error ?? t("errors.generic"));
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsResuming(false);
    }
  };

  return (
    <>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{t("settings.billingPage.title")}</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {t("settings.billingPage.subtitle")}
          </p>
        </div>

        {/* Current Plan */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 shrink-0">
                  <IconCrown className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold">{planDetails.name}</h3>
                    {currentTier !== "free" && (
                      <Badge variant={isCancelled ? "outline" : "secondary"}>
                        {isCancelled ? t("settings.billingPage.cancelled") : t("settings.billingPage.active")}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                {renewalDate && currentTier !== "free" && (
                  <p className="text-sm text-muted-foreground">
                    {isCancelled
                      ? t("settings.billingPage.endsOn").replace("{date}", formatDate(renewalDate, locale))
                      : t("settings.billingPage.renewsOn").replace("{date}", formatDate(renewalDate, locale))}
                  </p>
                )}
                <Button
                  variant="outline"
                  onClick={() => setPlanModalOpen(true)}
                  className="shrink-0"
                >
                  {currentTier === "free" ? t("settings.billingPage.upgradePlan") : t("settings.billingPage.adjustPlan")}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Invoices - only for paid users */}
        {currentTier !== "free" && (
          <Card>
            <CardHeader className="pb-0 pt-6">
              <CardTitle className="flex items-center gap-2 text-base">
                <IconFileInvoice className="h-4 w-4" />
                {t("settings.billingPage.billingHistory")}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {invoicesLoading ? (
                <div className="flex items-center justify-center py-8">
                  <IconLoader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : invoices.length === 0 ? (
                <div className="space-y-3 py-8 text-center">
                  <p className="text-sm text-muted-foreground">
                    {t("settings.billingPage.noInvoices")}
                  </p>
                </div>
              ) : (
                <InvoicesDataTable invoices={invoices} />
              )}
            </CardContent>
          </Card>
        )}

        {/* Resume Plan (cancelled but still in active period) */}
        {currentTier !== "free" && isCancelled && (
          <Card className="border-primary/50">
            <CardContent className="pt-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">{t("settings.billingPage.resumeTitle")}</p>
                  <p className="text-sm text-muted-foreground">
                    {t("settings.billingPage.resumeDescription").replace("{date}", formatDate(renewalDate ?? null, locale))}
                  </p>
                </div>
                <Button
                  onClick={handleResumePlan}
                  disabled={isResuming}
                  className="shrink-0"
                >
                  {isResuming && (
                    <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                  )}
                  {t("settings.billingPage.resumePlan")}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Cancellation */}
        {currentTier !== "free" && !isCancelled && (
          <Card className="border-destructive/30">
            <CardContent className="pt-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-destructive">{t("settings.billingPage.cancelSubscription")}</p>
                  <p className="text-sm text-muted-foreground">
                    {t("settings.billingPage.cancelDescription")}
                  </p>
                </div>
                <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
                  <DialogTrigger asChild>
                    <Button variant="outline" className="text-destructive border-destructive/50 hover:bg-destructive/10 shrink-0">
                      {t("settings.billingPage.cancelPlan")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{t("settings.billingPage.cancelDialogTitle")}</DialogTitle>
                      <DialogDescription>
                        {t("settings.billingPage.cancelDialogDescription").replace("{planName}", planDetails.name)}
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <Button
                        variant="outline"
                        onClick={() => setCancelDialogOpen(false)}
                      >
                        {t("settings.billingPage.keepPlan")}
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={handleCancelPlan}
                        disabled={isUpdating}
                      >
                        {isUpdating && (
                          <IconLoader2 className="me-2 h-4 w-4 animate-spin" />
                        )}
                        {t("settings.billingPage.yesCancelPlan")}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Plan Selection Modal */}
      <PlanSelectionModal
        open={planModalOpen}
        onOpenChange={handlePlanModalOpenChange}
        subscription={subscription}
        userEmail={userEmail}
      />
    </>
  );
}
