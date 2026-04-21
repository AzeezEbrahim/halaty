import { createAdminClient } from '@workspace/supabase/server';
import type { TablesUpdate } from '@workspace/supabase/types';
import type { Membership, Payment, SetupIntent } from '@whop/sdk/resources';

export interface WhopBillingIdentifiers {
  billing_provider_id?: string | null;
  billing_customer_id?: string | null;
  billing_member_id?: string | null;
}

type SubscriptionBillingUpdate = TablesUpdate<'subscriptions'> & {
  billing_member_id?: string | null;
};

export function getWhopBillingIdentifiersFromMembership(
  membership: Membership
): WhopBillingIdentifiers {
  return {
    billing_provider_id: membership.id,
    billing_customer_id: membership.user?.id ?? null,
    billing_member_id: membership.member?.id ?? null,
  };
}

export function getWhopBillingIdentifiersFromPayment(
  payment: Payment
): WhopBillingIdentifiers {
  return {
    billing_provider_id: payment.membership?.id ?? null,
    billing_customer_id: payment.user?.id ?? null,
    billing_member_id: payment.member?.id ?? null,
  };
}

export function getWhopBillingIdentifiersFromSetupIntent(
  setupIntent: SetupIntent
): WhopBillingIdentifiers {
  return {
    billing_customer_id: setupIntent.member?.user?.id ?? null,
    billing_member_id: setupIntent.member?.id ?? null,
  };
}

function hasIdentifierField(
  identifiers: WhopBillingIdentifiers,
  key: keyof WhopBillingIdentifiers
): boolean {
  return Object.prototype.hasOwnProperty.call(identifiers, key);
}

export async function syncSubscriptionWhopBillingIdentifiers(
  subscriptionId: string,
  identifiers: WhopBillingIdentifiers
): Promise<void> {
  const updates: SubscriptionBillingUpdate = {};

  if (hasIdentifierField(identifiers, 'billing_provider_id')) {
    updates.billing_provider_id = identifiers.billing_provider_id ?? null;
  }

  if (hasIdentifierField(identifiers, 'billing_customer_id')) {
    updates.billing_customer_id = identifiers.billing_customer_id ?? null;
  }

  if (hasIdentifierField(identifiers, 'billing_member_id')) {
    updates.billing_member_id = identifiers.billing_member_id ?? null;
  }

  if (Object.keys(updates).length === 0) {
    return;
  }

  updates.updated_at = new Date().toISOString();

  const adminClient = await createAdminClient();
  await adminClient.from('subscriptions').update(updates).eq('id', subscriptionId);
}
