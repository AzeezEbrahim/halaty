"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Progress } from "@workspace/ui/components/progress";
import { IconSparkles, IconCloud } from "@tabler/icons-react";
import type { Subscription } from "@/lib/queries/subscription";
import type { StorageUsage, AiCredits } from "@/lib/queries/usage";

interface UsagePageClientProps {
  subscription: Subscription | null;
  storageUsage: StorageUsage | null;
  aiCredits: AiCredits | null;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "N/A";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function UsagePageClient({
  subscription,
  storageUsage,
  aiCredits,
}: UsagePageClientProps) {
  // AI Credits calculation
  const creditsRemaining = aiCredits?.credits_remaining ?? 0;
  const creditsTotal = aiCredits?.credits_monthly_allocation ?? 5;
  const creditsUsed = creditsTotal - creditsRemaining;
  const creditsPercentage = Math.min((creditsUsed / creditsTotal) * 100, 100);
  const creditsResetDate = aiCredits?.period_end;

  // Storage calculation
  const maxStorageBytes = subscription?.max_storage_bytes ?? 104857600; // 100MB default
  const usedStorageBytes = Number(storageUsage?.total_bytes ?? 0);
  const storagePercentage = Math.min((usedStorageBytes / maxStorageBytes) * 100, 100);
  const storageRemaining = maxStorageBytes - usedStorageBytes;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Usage</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Monitor your AI credits and storage usage
        </p>
      </div>

      {/* AI Credits */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <IconSparkles className="h-5 w-5 text-primary" />
            <CardTitle>AI Credits</CardTitle>
          </div>
          <CardDescription>
            Used for document analysis, summaries, and AI-powered features
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">{creditsUsed} of {creditsTotal} used</span>
              <span className="text-muted-foreground">
                {creditsRemaining} remaining
              </span>
            </div>
            <Progress value={creditsPercentage} className="h-2" />
          </div>
          <p className="text-sm text-muted-foreground">
            Resets on {formatDate(creditsResetDate)}
          </p>
        </CardContent>
      </Card>

      {/* Storage */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <IconCloud className="h-5 w-5 text-primary" />
            <CardTitle>Storage</CardTitle>
          </div>
          <CardDescription>
            Space used by your documents, imaging, and other files
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">
                {formatBytes(usedStorageBytes)} of {formatBytes(maxStorageBytes)} used
              </span>
              <span className="text-muted-foreground">
                {formatBytes(storageRemaining)} remaining
              </span>
            </div>
            <Progress value={storagePercentage} className="h-2" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
