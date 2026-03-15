"use client";

import * as React from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Button } from "@workspace/ui/components/button";
import {
  IconCreditCard,
  IconLoader2,
  IconPlus,
} from "@tabler/icons-react";
import { createSetupIntent } from "@/lib/actions/billing";
import { useLocale } from "@/components/providers/locale-provider";
import { WhopCheckoutEmbed } from "@whop/checkout/react";

// For sandbox mode
const isSandbox = process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_WHOP_SANDBOX === 'true';

interface PaymentMethod {
  id: string;
  last4: string | null;
  brand: string | null;
  expMonth: number | null;
  expYear: number | null;
  createdAt?: string;
}

interface PaymentMethodManagerProps {
  userEmail?: string;
  initialMethods?: PaymentMethod[];
}

const CARD_BRANDS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  discover: "Discover",
};

export function PaymentMethodManager({ userEmail, initialMethods }: PaymentMethodManagerProps) {
  const { t } = useLocale();
  const [showCheckout, setShowCheckout] = React.useState(false);
  const [checkoutId, setCheckoutId] = React.useState<string | null>(null);
  const [isCreatingSetup, setIsCreatingSetup] = React.useState(false);
  const [methods, setMethods] = React.useState<PaymentMethod[]>(initialMethods ?? []);
  const [isLoading, setIsLoading] = React.useState(!initialMethods);
  const hasSavedMethods = methods.length > 0;

  const refreshMethods = React.useCallback(async () => {
    try {
      const response = await fetch("/api/billing/payment-methods");
      const data = await response.json();

      setMethods(data.methods ?? []);
    } catch (error) {
      console.error("[PaymentMethod] Failed to fetch:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (initialMethods) {
      return;
    }

    setIsLoading(true);
    void refreshMethods();
  }, [initialMethods, refreshMethods]);

  const handleAddPaymentMethod = async () => {
    setIsCreatingSetup(true);
    try {
      const result = await createSetupIntent();
      if (result.checkoutId) {
        console.log('[PaymentMethod] Checkout ID created:', result.checkoutId);
        setCheckoutId(result.checkoutId);
        setShowCheckout(true);
      } else {
        console.error('[PaymentMethod] Failed to create setup intent:', result.error);
        toast.error(result.error ?? t("settings.billingPage.paymentMethodError"));
      }
    } catch (error) {
      console.error("[PaymentMethod] Failed to create setup intent:", error);
      toast.error(t("settings.billingPage.paymentMethodError"));
    } finally {
      setIsCreatingSetup(false);
    }
  };

  const handleCheckoutComplete = () => {
    setShowCheckout(false);
    setCheckoutId(null);
    toast.success(t("settings.billingPage.paymentMethodSuccess"));
    setIsLoading(true);
    void refreshMethods();
  };

  const formatCardNumber = (brand: string | null, last4: string | null) => {
    const brandName = brand ? (CARD_BRANDS[brand.toLowerCase()] ?? brand) : "Card";
    return `${brandName} •••• ${last4 ?? '****'}`;
  };

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <IconCreditCard className="h-4 w-4" />
            {t("settings.billingPage.paymentMethod")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Existing payment methods */}
          {isLoading ? (
            <div className="flex items-center justify-center py-4">
              <IconLoader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : methods.length > 0 ? (
            <div className="space-y-2">
              {methods.map((method) => (
                <div
                  key={method.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-12 bg-gradient-to-br from-gray-700 to-gray-900 rounded flex items-center justify-center">
                      <IconCreditCard className="h-4 w-4 text-white" />
                    </div>
                    <div>
                      <p className="font-medium text-sm">
                        {formatCardNumber(method.brand, method.last4)}
                      </p>
                      {method.expMonth && method.expYear && (
                        <p className="text-xs text-muted-foreground">
                          {t("settings.billingPage.expires")} {method.expMonth}/{method.expYear}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("settings.billingPage.addPaymentMethodDesc")}
            </p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              onClick={handleAddPaymentMethod}
              disabled={isCreatingSetup}
              variant={hasSavedMethods ? "outline" : "default"}
              className="w-full"
            >
              {isCreatingSetup && <IconLoader2 className="me-2 h-4 w-4 animate-spin" />}
              <IconPlus className="me-2 h-4 w-4" />
              {hasSavedMethods
                ? t("settings.billingPage.addAnotherPaymentMethod")
                : t("settings.billingPage.addPaymentMethod")}
            </Button>
          </div>
          {hasSavedMethods && (
            <p className="text-xs text-muted-foreground">
              {t("settings.billingPage.paymentMethodLimitNotice")}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Embedded Checkout for Payment Method Setup */}
      {showCheckout && checkoutId && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="w-full max-w-md mx-4 bg-background rounded-lg shadow-lg border overflow-hidden">
            <div className="p-4 border-b flex items-center justify-between">
              <h3 className="font-semibold">{t("settings.billingPage.addPaymentMethod")}</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowCheckout(false);
                  setCheckoutId(null);
                }}
              >
                ×
              </Button>
            </div>
            <div className="min-h-[400px]">
              <WhopCheckoutEmbed
                sessionId={checkoutId}
                onComplete={handleCheckoutComplete}
                environment={isSandbox ? "sandbox" : undefined}
                setupFutureUsage="off_session"
                skipRedirect={true}
                prefill={userEmail ? { email: userEmail } : undefined}
                disableEmail={!!userEmail}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
