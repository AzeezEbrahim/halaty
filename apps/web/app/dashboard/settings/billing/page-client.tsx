"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Button } from "@workspace/ui/components/button";
import { Badge } from "@workspace/ui/components/badge";
import { Separator } from "@workspace/ui/components/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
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

interface BillingPageClientProps {
  subscription: Subscription | null;
  userId: string;
}

interface PlanDetail {
  name: string;
  description: string;
  price: string;
}

const DEFAULT_PLAN: PlanDetail = {
  name: "Free Plan",
  description: "Basic access with limited storage and AI credits",
  price: "Free",
};

const PLAN_DETAILS: Record<string, PlanDetail> = {
  free: DEFAULT_PLAN,
  basic: {
    name: "Basic Plan",
    description: "Enhanced storage, more AI credits, and case studies",
    price: "49 SAR/month",
  },
  family: {
    name: "Family Plan",
    description: "Full access for the whole family with shared resources",
    price: "99 SAR/month",
  },
};

// Mock invoices for demo
const MOCK_INVOICES = [
  {
    id: "inv_001",
    date: new Date("2026-01-07"),
    amount: "99.00 SAR",
    status: "paid" as const,
  },
  {
    id: "inv_002",
    date: new Date("2025-12-07"),
    amount: "99.00 SAR",
    status: "paid" as const,
  },
  {
    id: "inv_003",
    date: new Date("2025-11-07"),
    amount: "99.00 SAR",
    status: "paid" as const,
  },
];

function formatDate(date: Date | string | null): string {
  if (!date) return "N/A";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function BillingPageClient({ subscription, userId }: BillingPageClientProps) {
  const [isUpdating, setIsUpdating] = React.useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false);

  const currentTier = subscription?.tier ?? "free";
  const planDetails = PLAN_DETAILS[currentTier] ?? DEFAULT_PLAN;
  const renewalDate = subscription?.current_period_end;

  // Mock payment method (would come from Polar in production)
  const hasPaymentMethod = currentTier !== "free";
  const mockPaymentMethod = hasPaymentMethod
    ? { brand: "Visa", last4: "4242", expiryMonth: 12, expiryYear: 2027 }
    : null;


  const handleUpdatePayment = () => {
    toast.info("Payment update would redirect to Polar");
  };

  const handleViewInvoice = (invoiceId: string) => {
    toast.info(`Invoice ${invoiceId} would download from Polar`);
  };

  const handleCancelPlan = async () => {
    if (currentTier === "free") return;

    setIsUpdating(true);
    try {
      const result = await updateSubscriptionTier("free");
      if (result.success) {
        toast.success("Plan cancelled. You've been moved to the free plan.");
        setCancelDialogOpen(false);
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to cancel plan");
      }
    } catch {
      toast.error("An error occurred");
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Billing</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your subscription and payment details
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
                    <Badge variant="secondary">Active</Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {planDetails.description}
                </p>
                {renewalDate && currentTier !== "free" && (
                  <p className="text-sm text-muted-foreground mt-1">
                    Renews on {formatDate(renewalDate)}
                  </p>
                )}
              </div>
            </div>
            <Button variant="outline" asChild>
              <Link href="/dashboard/settings/billing/change-plan">
                Adjust plan
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Separator />

      {/* Payment Method */}
      <div>
        <h3 className="text-lg font-medium mb-3">Payment</h3>
        <Card>
          <CardContent className="pt-6">
            {mockPaymentMethod ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-md bg-muted">
                    <IconCreditCard className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-medium">
                      {mockPaymentMethod.brand} ending in {mockPaymentMethod.last4}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Expires {mockPaymentMethod.expiryMonth}/{mockPaymentMethod.expiryYear}
                    </p>
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={handleUpdatePayment}>
                  Update
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <p className="text-muted-foreground">No payment method on file</p>
                <Button variant="outline" size="sm" onClick={handleUpdatePayment}>
                  Add payment method
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Separator />

      {/* Invoices */}
      <div>
        <h3 className="text-lg font-medium mb-3">Invoices</h3>
        <Card>
          <CardContent className="pt-6">
            {currentTier === "free" ? (
              <p className="text-muted-foreground text-center py-4">
                No invoices yet. Upgrade your plan to see billing history.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {MOCK_INVOICES.map((invoice) => (
                    <TableRow key={invoice.id}>
                      <TableCell>{formatDate(invoice.date)}</TableCell>
                      <TableCell>{invoice.amount}</TableCell>
                      <TableCell>
                        <Badge
                          variant={invoice.status === "paid" ? "default" : "secondary"}
                        >
                          {invoice.status === "paid" ? "Paid" : "Pending"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleViewInvoice(invoice.id)}
                        >
                          <IconFileInvoice className="h-4 w-4 mr-1" />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Cancellation */}
      {currentTier !== "free" && (
        <>
          <Separator />
          <div>
            <h3 className="text-lg font-medium mb-3">Cancellation</h3>
            <Card className="border-destructive/50">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">Cancel subscription</p>
                    <p className="text-sm text-muted-foreground">
                      Your plan will be downgraded to Free at the end of the billing period
                    </p>
                  </div>
                  <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
                    <DialogTrigger asChild>
                      <Button variant="destructive">Cancel plan</Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Cancel your subscription?</DialogTitle>
                        <DialogDescription>
                          You&apos;ll lose access to {planDetails.name} features at the end of
                          your current billing period. You can always resubscribe later.
                        </DialogDescription>
                      </DialogHeader>
                      <DialogFooter>
                        <Button
                          variant="outline"
                          onClick={() => setCancelDialogOpen(false)}
                        >
                          Keep plan
                        </Button>
                        <Button
                          variant="destructive"
                          onClick={handleCancelPlan}
                          disabled={isUpdating}
                        >
                          {isUpdating && (
                            <IconLoader2 className="mr-2 h-4 w-4 animate-spin" />
                          )}
                          Yes, cancel plan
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

      <p className="text-xs text-muted-foreground text-center pt-4">
        In production, billing would be managed through Polar.
      </p>
    </div>
  );
}
