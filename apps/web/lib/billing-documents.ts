import type { Payments } from "@whop/sdk/resources/payments";
import type { Invoice, InvoiceListItem, Payment } from "@whop/sdk/resources/shared";
import { getBillingIntervalFromPlanId, getTierFromPlanId } from "@/lib/constants/whop";
import type { SubscriptionTier } from "@/lib/constants/pricing";

export type BillingDocumentSourceType = "invoice" | "payment";
export type BillingCycle = "monthly" | "yearly";

export interface BillingDocumentListItem {
  id: string;
  number: string;
  status: string;
  amountFormatted: string;
  createdAt: string;
  dueAt: string | null;
  billedTo: string | null;
  sourceType: BillingDocumentSourceType;
  planId: string | null;
  planTier: SubscriptionTier | null;
  billingCycle: BillingCycle | null;
  productName: string | null;
  documentUrl: string | null;
}

export interface BillingDocumentDetail extends BillingDocumentListItem {
  currency: string;
  paymentDate: string | null;
  paymentMethodBrand: string | null;
  paymentMethodLast4: string | null;
  paymentMethodType: string | null;
  billingReason: string | null;
  subtotalFormatted: string | null;
  totalFormatted: string | null;
  amountPaidFormatted: string | null;
  amountRemainingFormatted: string | null;
  invoiceAccessToken: string | null;
  whopUser: {
    id: string;
    name: string | null;
    username: string;
  } | null;
}

export function getWhopWebBaseUrl(): string {
  const sandboxFromPublicEnv = process.env.NEXT_PUBLIC_WHOP_SANDBOX === "true";
  const sandboxFromServerEnv = (process.env.WHOP_BASE_URL ?? "").includes("sandbox");

  return sandboxFromPublicEnv || sandboxFromServerEnv
    ? "https://sandbox.whop.com"
    : "https://whop.com";
}

export function getWhopReceiptUrl(paymentId: string): string {
  return `${getWhopWebBaseUrl()}/billing/receipt/${paymentId}/`;
}

export function formatCurrency(amount: number | null | undefined, currency: string | null | undefined): string {
  const normalizedCurrency = currency?.toUpperCase() ?? "USD";
  const safeAmount = amount ?? 0;

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: normalizedCurrency,
    }).format(safeAmount);
  } catch {
    return `${safeAmount.toFixed(2)} ${normalizedCurrency}`;
  }
}

function getPlanContext(planId: string | null | undefined, productName: string | null = null) {
  if (!planId) {
    return {
      planId: null,
      planTier: null as SubscriptionTier | null,
      billingCycle: null as BillingCycle | null,
      productName,
    };
  }

  return {
    planId,
    planTier: getTierFromPlanId(planId),
    billingCycle: getBillingIntervalFromPlanId(planId),
    productName,
  };
}

export function buildBillingDocumentFromInvoice(invoice: BillingInvoiceSource): BillingDocumentListItem {
  const plan = getPlanContext(invoice.current_plan.id);

  return {
    id: invoice.id,
    number: invoice.number,
    status: invoice.status,
    amountFormatted: invoice.current_plan.formatted_price,
    createdAt: invoice.created_at,
    dueAt: invoice.due_date,
    billedTo: invoice.email_address,
    sourceType: "invoice",
    documentUrl: null,
    ...plan,
  };
}

export function buildBillingDocumentFromPayment(
  payment: BillingPaymentSource,
  fallbackEmail: string | null = null
): BillingDocumentListItem {
  const plan = getPlanContext(payment.plan?.id ?? null, payment.product?.title ?? null);

  return {
    id: payment.id,
    number: payment.id.replace(/^pay_/, "").slice(0, 8).toUpperCase(),
    status: payment.status ?? "paid",
    amountFormatted: formatCurrency(payment.total ?? payment.amount_after_fees, payment.currency),
    createdAt: payment.paid_at ?? payment.created_at,
    dueAt: null,
    billedTo: payment.user?.email ?? fallbackEmail,
    sourceType: "payment",
    documentUrl: getWhopReceiptUrl(payment.id),
    ...plan,
  };
}

export function buildBillingDocumentDetailFromInvoice(invoice: Invoice): BillingDocumentDetail {
  const base = buildBillingDocumentFromInvoice(invoice);
  const amountFormatted = invoice.current_plan.formatted_price;

  return {
    ...base,
    currency: invoice.current_plan.currency,
    paymentDate: invoice.status === "paid" ? invoice.created_at : null,
    paymentMethodBrand: null,
    paymentMethodLast4: null,
    paymentMethodType: null,
    billingReason: null,
    subtotalFormatted: amountFormatted,
    totalFormatted: amountFormatted,
    amountPaidFormatted: invoice.status === "paid" ? amountFormatted : formatCurrency(0, invoice.current_plan.currency),
    amountRemainingFormatted: invoice.status === "paid" ? formatCurrency(0, invoice.current_plan.currency) : amountFormatted,
    invoiceAccessToken: invoice.fetch_invoice_token,
    whopUser: invoice.user
      ? {
          id: invoice.user.id,
          name: invoice.user.name,
          username: invoice.user.username,
        }
      : null,
  };
}

export function buildBillingDocumentDetailFromPayment(
  payment: Payment,
  fallbackEmail: string | null = null
): BillingDocumentDetail {
  const base = buildBillingDocumentFromPayment(payment, fallbackEmail);
  const total = payment.total ?? payment.amount_after_fees;
  const subtotal = payment.subtotal ?? total;
  const currency = payment.currency ?? "usd";
  const paidAmount = payment.status === "paid" ? total : 0;
  const remainingAmount = payment.status === "paid" ? 0 : total;
  const cardBrand = payment.card_brand ?? payment.payment_method?.card?.brand ?? null;
  const cardLast4 = payment.card_last4 ?? payment.payment_method?.card?.last4 ?? null;

  return {
    ...base,
    currency,
    paymentDate: payment.paid_at ?? payment.created_at,
    paymentMethodBrand: cardBrand,
    paymentMethodLast4: cardLast4,
    paymentMethodType: payment.payment_method_type ?? payment.payment_method?.payment_method_type ?? null,
    billingReason: payment.billing_reason,
    subtotalFormatted: formatCurrency(subtotal, currency),
    totalFormatted: formatCurrency(total, currency),
    amountPaidFormatted: formatCurrency(paidAmount, currency),
    amountRemainingFormatted: formatCurrency(remainingAmount, currency),
    invoiceAccessToken: null,
    whopUser: payment.user
      ? {
          id: payment.user.id,
          name: payment.user.name,
          username: payment.user.username,
        }
      : null,
  };
}
type BillingInvoiceSource = Invoice | InvoiceListItem;
type BillingPaymentSource = Payment | Payments.PaymentListResponse;
