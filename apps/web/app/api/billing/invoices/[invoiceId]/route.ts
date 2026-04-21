import { NextResponse } from "next/server";
import {
  buildBillingDocumentDetailFromInvoice,
  buildBillingDocumentDetailFromPayment,
} from "@/lib/billing-documents";
import { getCurrentBillingContext } from "@/lib/queries/billing";
import { getWhop } from "@/lib/whop";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ invoiceId: string }> }
) {
  const current = await getCurrentBillingContext();

  if (!current) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { invoiceId } = await params;
  const email = current.user.email?.toLowerCase() ?? null;
  const whopUserId = current.subscription?.billing_customer_id ?? null;
  const membershipId = current.subscription?.billing_provider_id ?? null;
  const memberId = current.subscription?.billing_member_id ?? null;

  try {
    if (!invoiceId.startsWith("pay_")) {
      const invoice = await getWhop().invoices.retrieve(invoiceId);

      const isAuthorized =
        (whopUserId && invoice.user?.id === whopUserId) ||
        (email && invoice.email_address?.toLowerCase() === email);

      if (!isAuthorized) {
        return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
      }

      return NextResponse.json({
        invoice: buildBillingDocumentDetailFromInvoice(invoice),
      });
    }

    const payment = await getWhop().payments.retrieve(invoiceId);

    const isAuthorized =
      (membershipId && payment.membership?.id === membershipId) ||
      (memberId && payment.member?.id === memberId) ||
      (whopUserId && payment.user?.id === whopUserId) ||
      (email && payment.user?.email?.toLowerCase() === email);

    if (!isAuthorized) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    return NextResponse.json({
      invoice: buildBillingDocumentDetailFromPayment(payment, current.user.email ?? null),
    });
  } catch (error) {
    console.error("[Billing] Failed to fetch invoice details:", error);
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }
}
