import { NextResponse } from "next/server";
import type { InvoiceStatus } from "@whop/sdk/resources/shared";
import {
  buildBillingDocumentFromInvoice,
  buildBillingDocumentFromPayment,
  type BillingDocumentListItem,
} from "@/lib/billing-documents";
import { getCurrentBillingContext } from "@/lib/queries/billing";
import { getWhop, getWhopCompanyId } from "@/lib/whop";

const VISIBLE_INVOICE_STATUSES: InvoiceStatus[] = ["paid", "open", "past_due", "void"];
const EMPTY_INVOICES: BillingDocumentListItem[] = [];

export async function GET() {
  const current = await getCurrentBillingContext();

  if (!current) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!current.subscription || current.subscription.tier === "free") {
    return NextResponse.json({ invoices: EMPTY_INVOICES });
  }

  const companyId = await getWhopCompanyId();
  if (!companyId) {
    return NextResponse.json({ invoices: EMPTY_INVOICES });
  }

  try {
    // Per Whop's OpenAPI spec, /invoices does NOT support `include_free`,
    // `query`, or filtering by membership/member. We can only match on
    // invoice.user.id or invoice.email_address. For $0 promo subscriptions
    // we expect this to return nothing — the payments-list fallback below
    // (which DOES support `include_free`) is what actually surfaces the row.
    const response = await getWhop().invoices.list({
      company_id: companyId,
      first: 100,
      order: 'created_at',
      direction: 'desc',
      statuses: VISIBLE_INVOICE_STATUSES,
    });

    const email = current.user.email?.toLowerCase() ?? null;
    const whopUserId = current.subscription.billing_customer_id;

    const invoices = response.data
      .filter((invoice) => {
        if (whopUserId && invoice.user?.id === whopUserId) {
          return true;
        }
        if (email && invoice.email_address?.toLowerCase() === email) {
          return true;
        }
        return false;
      })
      .map((invoice) => buildBillingDocumentFromInvoice(invoice));

    if (invoices.length > 0) {
      return NextResponse.json({ invoices });
    }

    const paymentQuery =
      current.subscription.billing_provider_id ??
      current.subscription.billing_customer_id ??
      current.user.email ??
      undefined;

    const payments = await getWhop().payments.list({
      company_id: companyId,
      first: 100,
      order: 'created_at',
      direction: 'desc',
      statuses: ["paid", "open", "pending", "uncollectible", "void"],
      query: paymentQuery,
      // Whop excludes zero-amount records by default. Without this, a
      // 100%-off promo payment never appears in the response — which is
      // exactly the prod symptom (works in dev with non-zero test cards,
      // empty in prod for the $0 promo).
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      include_free: true,
    } as any);

    const billingProviderId = current.subscription.billing_provider_id;
    const billingMemberId = current.subscription.billing_member_id;

    const paymentInvoices = payments.data
      .filter((payment) => {
        if (billingProviderId && payment.membership?.id === billingProviderId) {
          return true;
        }

        if (billingMemberId && payment.member?.id === billingMemberId) {
          return true;
        }

        if (whopUserId && payment.user?.id === whopUserId) {
          return true;
        }

        if (email && payment.user?.email?.toLowerCase() === email) {
          return true;
        }

        return false;
      })
      .map((payment) => buildBillingDocumentFromPayment(payment, current.user.email ?? null));

    return NextResponse.json({ invoices: paymentInvoices });
  } catch (error) {
    console.error("[Billing] Failed to fetch invoices:", error);

    return NextResponse.json({ invoices: EMPTY_INVOICES });
  }
}
