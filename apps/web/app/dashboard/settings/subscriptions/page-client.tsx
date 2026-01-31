"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { IconCheck, IconLoader2 } from "@tabler/icons-react";
import { updateSubscriptionTier } from "@/lib/actions/subscription";
import type { Subscription } from "@/lib/queries/subscription";
import type { StorageUsage, AiCredits } from "@/lib/queries/usage";

interface Plan {
  name: string;
  tier: "free" | "basic" | "family";
  price: string;
  priceNote?: string;
  features: string[];
}

const plans: Plan[] = [
  {
    name: "Free",
    tier: "free",
    price: "Free",
    features: [
      "1 profile",
      "Upload: 10 records (docs/imaging)",
      "100MB storage",
      "1 case study (2 records)",
      "5 AI credits/month",
      "1 share for 24 hours",
    ],
  },
  {
    name: "Basic",
    tier: "basic",
    price: "49 SAR",
    priceNote: "/month",
    features: [
      "1 profile",
      "100 records (within storage)",
      "10GB storage",
      "50 AI credits/month",
      "10 case studies",
      "Share via link/QR + custom expiry",
    ],
  },
  {
    name: "Family",
    tier: "family",
    price: "99 SAR",
    priceNote: "/month",
    features: [
      "All basic features",
      "1 owner + up to 5 family members",
      "50GB storage",
      "200 AI credits/month (shared pool)",
      "Multi-profile dashboards (color-coded)",
      "Extended share expiration",
    ],
  },
];

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

interface SubscriptionPageClientProps {
  subscription: Subscription | null;
  storageUsage: StorageUsage | null;
  aiCredits: AiCredits | null;
}

export function SubscriptionPageClient({
  subscription,
  storageUsage,
  aiCredits,
}: SubscriptionPageClientProps) {
  const [isUpdating, setIsUpdating] = React.useState<string | null>(null);

  const currentTier = subscription?.tier ?? "free";
  const maxStorageBytes = subscription?.max_storage_bytes ?? 104857600;
  const usedStorageBytes = Number(storageUsage?.total_bytes ?? 0);
  const storagePercentage = Math.min((usedStorageBytes / maxStorageBytes) * 100, 100);

  const creditsRemaining = aiCredits?.credits_remaining ?? 0;
  const creditsTotal = aiCredits?.credits_monthly_allocation ?? 5;
  const creditsUsed = creditsTotal - creditsRemaining;
  const creditsPercentage = Math.min((creditsUsed / creditsTotal) * 100, 100);

  const handleUpgrade = async (tier: "free" | "basic" | "family") => {
    if (tier === currentTier) return;

    setIsUpdating(tier);
    try {
      const result = await updateSubscriptionTier(tier);
      if (result.success) {
        toast.success(`Successfully ${tier === "free" ? "downgraded" : "upgraded"} to ${tier} plan`);
      } else {
        toast.error(result.error?._form?.[0] ?? "Failed to update subscription");
      }
    } catch {
      toast.error("An error occurred");
    } finally {
      setIsUpdating(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Subscription</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your subscription and billing
        </p>
      </div>

      {/* Current Usage */}
      <Card>
        <CardHeader>
          <CardTitle>Current Usage</CardTitle>
          <CardDescription>
            Your storage and AI credits usage for this month
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Storage</span>
              <span className="text-sm text-muted-foreground">
                {formatBytes(usedStorageBytes)} / {formatBytes(maxStorageBytes)}
              </span>
            </div>
            <div className="w-full bg-muted rounded-full h-2">
              <div
                className="bg-primary h-2 rounded-full transition-all"
                style={{ width: `${storagePercentage}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">AI Credits</span>
              <span className="text-sm text-muted-foreground">
                {creditsUsed} / {creditsTotal} used
              </span>
            </div>
            <div className="w-full bg-muted rounded-full h-2">
              <div
                className="bg-primary h-2 rounded-full transition-all"
                style={{ width: `${creditsPercentage}%` }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Plans */}
      <div>
        <h3 className="text-lg font-medium mb-4">Available Plans</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = plan.tier === currentTier;
            const isLoading = isUpdating === plan.tier;

            return (
              <Card
                key={plan.name}
                className={isCurrent ? "border-primary" : ""}
              >
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">{plan.name}</CardTitle>
                    {isCurrent && <Badge>Current</Badge>}
                  </div>
                  <CardDescription className="text-2xl font-bold text-foreground">
                    {plan.price}
                    {plan.priceNote && (
                      <span className="text-sm font-normal text-muted-foreground">
                        {plan.priceNote}
                      </span>
                    )}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="space-y-2">
                    {plan.features.map((feature, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <IconCheck className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="w-full"
                    variant={isCurrent ? "secondary" : "default"}
                    disabled={isCurrent || isUpdating !== null}
                    onClick={() => handleUpgrade(plan.tier)}
                  >
                    {isLoading ? (
                      <>
                        <IconLoader2 className="mr-2 h-4 w-4 animate-spin" />
                        Updating...
                      </>
                    ) : isCurrent ? (
                      "Current Plan"
                    ) : plan.tier === "free" ? (
                      "Downgrade"
                    ) : (
                      "Upgrade"
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      <p className="text-xs text-muted-foreground text-center">
        Note: In production, subscription changes would be handled through a secure payment flow.
      </p>
    </div>
  );
}
