"use client";

import { WhopCheckoutEmbed } from "@whop/checkout/react";

interface EmbeddedCheckoutProps {
  sessionId: string;
  returnUrl: string;
  onComplete?: (sessionId: string, receiptOrSetupIntentId?: string) => void;
  prefillEmail?: string;
}

const isSandbox =
  process.env.NODE_ENV !== "production" ||
  process.env.NEXT_PUBLIC_WHOP_SANDBOX === "true";

export function EmbeddedCheckout({
  sessionId,
  returnUrl,
  onComplete,
  prefillEmail,
}: EmbeddedCheckoutProps) {
  return (
    <div className="w-full min-h-[500px]">
      <WhopCheckoutEmbed
        sessionId={sessionId}
        returnUrl={returnUrl}
        theme="system"
        prefill={prefillEmail ? { email: prefillEmail } : undefined}
        disableEmail={!!prefillEmail}
        onComplete={(returnedSessionId, receiptOrSetupIntentId) => {
          onComplete?.(returnedSessionId, receiptOrSetupIntentId);
        }}
        environment={isSandbox ? "sandbox" : undefined}
        setupFutureUsage="off_session"
        skipRedirect
      />
    </div>
  );
}
