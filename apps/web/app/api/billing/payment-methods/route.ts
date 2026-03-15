import { NextResponse } from 'next/server';
import { getCurrentBillingContext } from '@/lib/queries/billing';
import { getWhop } from '@/lib/whop';
import {
  getWhopBillingIdentifiersFromMembership,
  syncSubscriptionWhopBillingIdentifiers,
} from '@/lib/whop-billing';

interface PaymentMethodResponse {
  methods: Array<{
    id: string;
    last4: string | null;
    brand: string | null;
    expMonth: number | null;
    expYear: number | null;
    createdAt: string;
  }>;
}

export async function GET() {
  const current = await getCurrentBillingContext();

  if (!current) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!current.subscription?.billing_provider_id) {
    return NextResponse.json<PaymentMethodResponse>({
      methods: [],
    });
  }

  try {
    let memberId = current.subscription.billing_member_id;

    if (!memberId) {
      const membership = await getWhop().memberships.retrieve(
        current.subscription.billing_provider_id
      );

      memberId = membership.member?.id ?? null;

      await syncSubscriptionWhopBillingIdentifiers(
        current.subscription.id,
        getWhopBillingIdentifiersFromMembership(membership)
      );
    }

    if (!memberId) {
      return NextResponse.json<PaymentMethodResponse>({
        methods: [],
      });
    }

    const response = await getWhop().paymentMethods.list({
      member_id: memberId,
      first: 10,
    });

    const methods = response.data
      .filter((method) => method.typename === 'CardPaymentMethod')
      .map((method) => ({
        id: method.id,
        last4: method.card.last4,
        brand: method.card.brand,
        expMonth: method.card.exp_month,
        expYear: method.card.exp_year,
        createdAt: method.created_at,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json<PaymentMethodResponse>({
      methods,
    });
  } catch (error) {
    console.error('[Billing] Failed to fetch payment methods:', error);

    return NextResponse.json<PaymentMethodResponse>({
      methods: [],
    });
  }
}
