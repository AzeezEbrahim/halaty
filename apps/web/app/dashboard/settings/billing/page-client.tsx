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
  IconDownload,
  IconLoader2,
  IconSearch,
} from "@tabler/icons-react";
import { Input } from "@workspace/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { getPortalUrl, cancelSubscription, uncancelSubscription, getOrders, getOrderInvoice } from "@/lib/actions/polar";
import type { OrderItem } from "@/lib/actions/polar";
import type { Subscription } from "@/lib/queries/subscription";
import { TIER_PRICING, formatPrice, type SubscriptionTier } from "@/lib/constants/pricing";
import { SaudiRiyalIcon } from "@workspace/ui/components/icons";
import { useLocale } from "@/components/providers/locale-provider";

interface BillingPageClientProps {
  subscription: Subscription | null;
  checkoutError?: string;
}

interface PlanDetail {
  name: string;
  description: string;
  price: string;
}

function usePlanDetails(t: (key: string) => string): { plans: Record<string, PlanDetail>; defaultPlan: PlanDetail } {
  return React.useMemo(() => {
    const plans: Record<string, PlanDetail> = Object.fromEntries(
      (Object.entries(TIER_PRICING) as [SubscriptionTier, typeof TIER_PRICING.free][]).map(
        ([tier, info]) => [
          tier,
          {
            name: t(`billing.plans.${tier}`),
            description: t(`billing.planDescriptions.${tier}`),
            price: info.pricing.monthly === 0 ? t("billing.free") : formatPrice(info.pricing.monthly, "month"),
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
  }, [t]);
}

function formatDate(date: Date | string | null, locale: string = "en"): string {
  if (!date) return "N/A";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function BillingPageClient({ subscription, checkoutError }: BillingPageClientProps) {
  const { t, locale } = useLocale();
  const { plans: PLAN_DETAILS, defaultPlan: DEFAULT_PLAN } = usePlanDetails(t);
  const [isUpdating, setIsUpdating] = React.useState(false);
  const [isResuming, setIsResuming] = React.useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false);
  const [orders, setOrders] = React.useState<OrderItem[]>([]);
  const [ordersLoading, setOrdersLoading] = React.useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [dateFilter, setDateFilter] = React.useState<string>("all");

  const currentTier = subscription?.tier ?? "free";
  const isCancelled = subscription?.status === "cancelled";
  const planDetails = PLAN_DETAILS[currentTier] ?? DEFAULT_PLAN;
  const renewalDate = subscription?.current_period_end;

  // Show checkout error from redirect
  React.useEffect(() => {
    if (checkoutError) {
      toast.error(checkoutError);
    }
  }, [checkoutError]);

  // Fetch orders on mount for paid users
  React.useEffect(() => {
    if (currentTier === "free") return;
    setOrdersLoading(true);
    getOrders()
      .then(({ orders: fetched }) => setOrders(fetched))
      .catch(() => toast.error(t("settings.billingPage.loadOrdersFailed")))
      .finally(() => setOrdersLoading(false));
  }, [currentTier, t]);

  const handleDownloadInvoice = async (orderId: string) => {
    setDownloadingInvoice(orderId);
    try {
      const { url, error } = await getOrderInvoice(orderId);
      if (url) {
        window.open(url, "_blank");
      } else {
        toast.error(error ?? t("errors.generic"));
      }
    } catch {
      toast.error(t("errors.generic"));
    } finally {
      setDownloadingInvoice(null);
    }
  };

  // Build unique month options from orders (e.g. "2026-02")
  const dateOptions = React.useMemo(() => {
    const months = new Set<string>();
    for (const order of orders) {
      const d = new Date(order.createdAt);
      months.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    }
    return Array.from(months).sort().reverse();
  }, [orders]);

  const filteredOrders = orders.filter((order) => {
    const matchesSearch = searchQuery === "" ||
      order.productName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      order.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === "all" || order.status === statusFilter;
    const matchesDate = dateFilter === "all" || (() => {
      const d = new Date(order.createdAt);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` === dateFilter;
    })();
    return matchesSearch && matchesStatus && matchesDate;
  });

  const handleUpdatePayment = async () => {
    const { url } = await getPortalUrl();
    if (url) {
      window.location.href = url;
    }
  };

  const handleCancelPlan = async () => {
    if (currentTier === "free") return;

    setIsUpdating(true);
    try {
      const { success, error } = await cancelSubscription();
      if (success) {
        toast.success(t("settings.billingPage.cancelSuccess"));
        setCancelDialogOpen(false);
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
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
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
                <p className="text-sm text-muted-foreground mt-0.5">
                  {planDetails.description}
                </p>
                {renewalDate && currentTier !== "free" && (
                  <p className="text-sm text-muted-foreground mt-1">
                    {isCancelled
                      ? t("settings.billingPage.endsOn").replace("{date}", formatDate(renewalDate, locale))
                      : t("settings.billingPage.renewsOn").replace("{date}", formatDate(renewalDate, locale))}
                  </p>
                )}
              </div>
            </div>
            <Button variant="outline" asChild className="shrink-0">
              <Link href="/dashboard/settings/billing/change-plan">
                {t("settings.billingPage.adjustPlan")}
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Billing Portal - only for paid users */}
      {currentTier !== "free" && (
        <>
          <Separator />
          <div>
            <h3 className="text-lg font-medium mb-3">{t("settings.billingPage.billingDetails")}</h3>
            <Card>
              <CardContent className="pt-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-md bg-muted shrink-0">
                      <IconCreditCard className="h-5 w-5" />
                    </div>
                    <p className="text-muted-foreground">
                      {t("settings.billingPage.billingDetailsDescription")}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={handleUpdatePayment} className="shrink-0">
                    {t("settings.billingPage.manageSubscription")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Invoices - only for paid users */}
      {currentTier !== "free" && (
        <>
          <Separator />
          <div>
            <h3 className="text-lg font-medium mb-3">{t("settings.billingPage.invoices")}</h3>
            {ordersLoading ? (
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <IconLoader2 className="h-4 w-4 animate-spin" />
                    <p className="text-sm">{t("settings.billingPage.loadingOrders")}</p>
                  </div>
                </CardContent>
              </Card>
            ) : orders.length === 0 ? (
              <Card>
                <CardContent className="pt-6">
                  <p className="text-sm text-muted-foreground">{t("settings.billingPage.noInvoices")}</p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="pt-6 space-y-4">
                  {/* Search and filter */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="relative flex-1">
                      <IconSearch className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder={t("settings.billingPage.searchInvoices")}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="ps-9"
                      />
                    </div>
                    <Select value={dateFilter} onValueChange={setDateFilter}>
                      <SelectTrigger size="sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t("settings.billingPage.allDates")}</SelectItem>
                        {dateOptions.map((month) => {
                          const [y, m] = month.split("-");
                          const label = new Date(Number(y), Number(m) - 1).toLocaleDateString(
                            locale === "ar" ? "ar-SA-u-nu-latn" : "en-US",
                            { month: "short", year: "numeric" }
                          );
                          return <SelectItem key={month} value={month}>{label}</SelectItem>;
                        })}
                      </SelectContent>
                    </Select>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger size="sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t("settings.billingPage.allStatuses")}</SelectItem>
                        <SelectItem value="paid">{t("settings.billingPage.orderPaid")}</SelectItem>
                        <SelectItem value="pending">{t("settings.billingPage.orderPending")}</SelectItem>
                        <SelectItem value="refunded">{t("settings.billingPage.orderRefunded")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Table */}
                  <div className="max-h-64 overflow-auto rounded-md border">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-muted/50 backdrop-blur-sm">
                        <tr className="border-b">
                          <th className="text-start p-3 font-medium text-muted-foreground">{t("settings.billingPage.orderDate")}</th>
                          <th className="text-start p-3 font-medium text-muted-foreground">{t("settings.billingPage.invoiceProduct")}</th>
                          <th className="text-start p-3 font-medium text-muted-foreground">{t("settings.billingPage.orderAmount")}</th>
                          <th className="text-start p-3 font-medium text-muted-foreground">{t("settings.billingPage.orderStatus")}</th>
                          <th className="p-3 w-10" />
                        </tr>
                      </thead>
                      <tbody>
                        {filteredOrders.map((order) => (
                          <tr key={order.id} className="border-b last:border-0 hover:bg-muted/30">
                            <td className="p-3 text-muted-foreground">{formatDate(order.createdAt, locale)}</td>
                            <td className="p-3">{order.productName}</td>
                            <td className="p-3 font-medium inline-flex items-center gap-1">
                              {(order.amount / 100).toFixed(2)}
                              {order.currency.toUpperCase() === "SAR" ? (
                                <SaudiRiyalIcon className="inline h-[0.85em] w-[0.85em]" strokeWidth={2.5} />
                              ) : (
                                <span className="text-muted-foreground">{order.currency.toUpperCase()}</span>
                              )}
                            </td>
                            <td className="p-3">
                              <Badge variant={order.status === "paid" ? "secondary" : "outline"} className="text-xs">
                                {order.status === "paid" ? t("settings.billingPage.orderPaid")
                                  : order.status === "pending" ? t("settings.billingPage.orderPending")
                                  : t("settings.billingPage.orderRefunded")}
                              </Badge>
                            </td>
                            <td className="p-3">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => handleDownloadInvoice(order.id)}
                                disabled={downloadingInvoice === order.id}
                                title={t("settings.billingPage.downloadInvoice")}
                              >
                                {downloadingInvoice === order.id ? (
                                  <IconLoader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <IconDownload className="h-4 w-4" />
                                )}
                              </Button>
                            </td>
                          </tr>
                        ))}
                        {filteredOrders.length === 0 && (
                          <tr>
                            <td colSpan={5} className="p-6 text-center text-sm text-muted-foreground">
                              {t("settings.billingPage.noInvoices")}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </>
      )}

      {/* Resume Plan (cancelled but still in active period) */}
      {currentTier !== "free" && isCancelled && (
        <>
          <Separator />
          <div>
            <h3 className="text-lg font-medium mb-3">{t("settings.billingPage.subscription")}</h3>
            <Card>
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
          </div>
        </>
      )}

      {/* Cancellation */}
      {currentTier !== "free" && !isCancelled && (
        <>
          <Separator />
          <div>
            <h3 className="text-lg font-medium mb-3">{t("settings.billingPage.cancellation")}</h3>
            <Card className="border-destructive/50">
              <CardContent className="pt-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
