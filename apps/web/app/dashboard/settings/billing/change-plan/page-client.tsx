"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { PlanSelectionModal } from "@/components/billing/plan-selection-modal";
import type { Subscription } from "@/lib/queries/subscription";

interface ChangePlanPageClientProps {
  subscription: Subscription | null;
  userEmail?: string;
}

export function ChangePlanPageClient({
  subscription,
  userEmail,
}: ChangePlanPageClientProps) {
  const router = useRouter();
  const [open, setOpen] = React.useState(true);

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);

      if (!nextOpen) {
        router.replace("/dashboard/settings/billing");
      }
    },
    [router]
  );

  return (
    <PlanSelectionModal
      open={open}
      onOpenChange={handleOpenChange}
      subscription={subscription}
      userEmail={userEmail}
    />
  );
}
