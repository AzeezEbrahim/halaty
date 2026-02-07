"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Card, CardContent } from "@workspace/ui/components/card";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { Separator } from "@workspace/ui/components/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import {
  IconCrown,
  IconCreditCard,
  IconFileInvoice,
  IconLoader2,
} from "@tabler/icons-react";
import { updateSubscriptionTier } from "@/lib/actions/subscription";
import type { Subscription } from "@/lib/queries/subscription";
import { TIER_PRICING, formatPrice, type SubscriptionTier } from "@/lib/constants/pricing";
import { useLocale } from "@/components/providers/locale-provider";

interface BillingPageClientProps {
  subscription: Subscription | null;
}

interface PlanDetail {
  name: string;
  description: string;
  price: string;
}

// Build plan details from centralized pricing constants
const PLAN_DETAILS: Record<string, PlanDetail> = Object.fromEntries(
  (Object.entries(TIER_PRICING) as [SubscriptionTier, typeof TIER_PRICING.free][]).map(
    ([tier, info]) => [
      tier,
      {
        name: `${info.name} Plan`,
        description: info.description,
        price: formatPrice(info.pricing.monthly, "month"),
      },
    ]
  )
);

const DEFAULT_PLAN: PlanDetail = PLAN_DETAILS.free ?? {
  name: "Free Plan",
  description: "Basic access with limited storage and AI credits",
  price: "Free",
};

// TODO: Fetch real invoices from Polar API when integrated
// Invoice type for when Polar is integrated
// type Invoice = { id: string; date: Date; amount: string; status: "paid" | "pending" };

function formatDate(date: Date | string | null, locale: string = "en"): string {
  if (!date) return "N/A";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function BillingPageClient({ subscription }: BillingPageClientProps) {
  const { t, locale } = useLocale();
  const [isUpdating, setIsUpdating] = React.useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false);

  const currentTier = subscription?.tier ?? "free";
  const planDetails = PLAN_DETAILS[currentTier] ?? DEFAULT_PLAN;
  const renewalDate = subscription?.current_period_end;

  const handleUpdatePayment = () => {
    // TODO: Redirect to Polar customer portal when integrated
    toast.info(t("settings.billingPage.paymentRedirect"));
  };

  const handleCancelPlan = async () => {
    if (currentTier === "free") return;

    setIsUpdating(true);
    try {
      const result = await updateSubscriptionTier("free");
      if (result.success) {
        toast.success(t("settings.billingPage.cancelSuccess"));
        setCancelDialogOpen(false);
      } else {
        toast.error(result.error?._form?.[0] ?? t("settings.billingPage.cancelFailed"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setIsUpdating(false);
    }
  };

  return (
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
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
                <IconCrown className="h-6 w-6 text-primary" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold">{planDetails.name}</h3>
                  {currentTier !== "free" && (
                    <Badge variant="secondary">{t("settings.billingPage.active")}</Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {planDetails.description}
                </p>
                {renewalDate && currentTier !== "free" && (
                  <p className="text-sm text-muted-foreground mt-1">
                    {t("settings.billingPage.renewsOn").replace("{date}", formatDate(renewalDate, locale))}
                  </p>
                )}
              </div>
            </div>
            <Button variant="outline" asChild>
              <Link href="/dashboard/settings/billing/change-plan">
                {t("settings.billingPage.adjustPlan")}
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Separator />

      {/* Payment Method */}
      <div>
        <h3 className="text-lg font-medium mb-3">{t("settings.billingPage.payment")}</h3>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-muted">
                  <IconCreditCard className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-muted-foreground">
                    {currentTier === "free"
                      ? t("settings.billingPage.noPaymentRequired")
                      : t("settings.billingPage.paymentManagedByPolar")}
                  </p>
                </div>
              </div>
              {currentTier !== "free" && (
                <Button variant="outline" size="sm" onClick={handleUpdatePayment}>
                  {t("settings.billingPage.manage")}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Separator />

      {/* Invoices */}
      <div>
        <h3 className="text-lg font-medium mb-3">{t("settings.billingPage.invoices")}</h3>
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <IconFileInvoice className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <p className="text-muted-foreground">
                {currentTier === "free"
                  ? t("settings.billingPage.noInvoicesFree")
                  : t("settings.billingPage.noInvoicesPending")}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Cancellation */}
      {currentTier !== "free" && (
        <>
          <Separator />
          <div>
            <h3 className="text-lg font-medium mb-3">{t("settings.billingPage.cancellation")}</h3>
            <Card className="border-destructive/50">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{t("settings.billingPage.cancelSubscription")}</p>
                    <p className="text-sm text-muted-foreground">
                      {t("settings.billingPage.cancelDescription")}
                    </p>
                  </div>
                  <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
                    <DialogTrigger asChild>
                      <Button variant="destructive">{t("settings.billingPage.cancelPlan")}</Button>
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
          </div>
        </>
      )}
    </div>
  );
}
