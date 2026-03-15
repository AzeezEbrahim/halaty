'use server';

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@workspace/supabase/server';
import { getPlanId } from '@/lib/constants/whop';
import type { SubscriptionTier } from '@/lib/constants/pricing';
import { getCurrentBillingContext } from '@/lib/queries/billing';
import { getWhopCompanyId, getWhop } from '@/lib/whop';

type BillingCycle = 'monthly' | 'yearly';

const BILLING_PAGE_PATH = '/dashboard/settings/billing';
const BILLING_SUCCESS_PATH = '/dashboard/settings/billing/success';

function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
}

async function requireCurrentBillingContext() {
  const current = await getCurrentBillingContext();

  if (!current) {
    return {
      current: null,
      error: 'Not authenticated',
    } as const;
  }

  return {
    current,
    error: null,
  } as const;
}

export async function createCheckoutSession(
  tier: SubscriptionTier,
  billingCycle: BillingCycle
): Promise<{ checkoutId: string | null; checkoutUrl: string | null; error?: string }> {
  if (tier === 'free') {
    return { checkoutId: null, checkoutUrl: null, error: 'Free plans do not require checkout' };
  }

  const planId = getPlanId(tier, billingCycle);

  if (!planId) {
    return { checkoutId: null, checkoutUrl: null, error: 'Invalid plan selection' };
  }

  const { current, error } = await requireCurrentBillingContext();
  if (!current) {
    return { checkoutId: null, checkoutUrl: null, error: error ?? 'Not authenticated' };
  }

  if (current.subscription && current.subscription.tier !== 'free') {
    return {
      checkoutId: null,
      checkoutUrl: null,
      error:
        'Use the Whop billing portal to manage or change your current paid subscription.',
    };
  }

  try {
    const appUrl = getAppUrl();
    const config = await getWhop().checkoutConfigurations.create({
      plan_id: planId,
      redirect_url: `${appUrl}${BILLING_SUCCESS_PATH}`,
      source_url: `${appUrl}${BILLING_PAGE_PATH}`,
      metadata: {
        internal_user_id: current.user.id,
        tier,
        billing_interval: billingCycle,
      },
    });

    return { checkoutId: config.id, checkoutUrl: config.purchase_url };
  } catch (err) {
    console.error('[Billing] Failed to create checkout session:', err);
    return {
      checkoutId: null,
      checkoutUrl: null,
      error: err instanceof Error ? err.message : 'Failed to create checkout session',
    };
  }
}

export async function cancelSubscription(): Promise<{ success: boolean; error?: string }> {
  const { current, error } = await requireCurrentBillingContext();
  if (!current) {
    return { success: false, error: error ?? 'Not authenticated' };
  }

  if (!current.subscription?.billing_provider_id) {
    return { success: false, error: 'No active subscription found' };
  }

  try {
    await getWhop().memberships.cancel(current.subscription.billing_provider_id, {
      cancellation_mode: 'at_period_end',
    });

    const adminClient = await createAdminClient();

    await adminClient
      .from('subscriptions')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('user_id', current.user.id);

    revalidatePath(BILLING_PAGE_PATH);

    return { success: true };
  } catch (err) {
    console.error('[Billing] Failed to cancel subscription:', err);
    return { success: false, error: 'Failed to cancel subscription' };
  }
}

export async function uncancelSubscription(): Promise<{ success: boolean; error?: string }> {
  const { current, error } = await requireCurrentBillingContext();
  if (!current) {
    return { success: false, error: error ?? 'Not authenticated' };
  }

  if (!current.subscription?.billing_provider_id) {
    return { success: false, error: 'No active subscription found' };
  }

  try {
    await getWhop().memberships.uncancel(current.subscription.billing_provider_id);

    const adminClient = await createAdminClient();

    await adminClient
      .from('subscriptions')
      .update({ status: 'active', updated_at: new Date().toISOString() })
      .eq('user_id', current.user.id);

    revalidatePath(BILLING_PAGE_PATH);

    return { success: true };
  } catch (err) {
    console.error('[Billing] Failed to reactivate subscription:', err);
    return { success: false, error: 'Failed to reactivate subscription' };
  }
}

export async function createSetupIntent(): Promise<{ checkoutId: string | null; error?: string }> {
  const companyId = await getWhopCompanyId();

  if (!companyId) {
    return {
      checkoutId: null,
      error:
        'WHOP_COMPANY_ID not configured. Add it to your environment or connect a company API key.',
    };
  }

  const { current, error } = await requireCurrentBillingContext();
  if (!current) {
    return { checkoutId: null, error: error ?? 'Not authenticated' };
  }

  try {
    const appUrl = getAppUrl();
    const config = await getWhop().checkoutConfigurations.create({
      mode: 'setup',
      company_id: companyId,
      redirect_url: `${appUrl}${BILLING_PAGE_PATH}?paymentMethodUpdated=true`,
      source_url: `${appUrl}${BILLING_PAGE_PATH}`,
      metadata: {
        internal_user_id: current.user.id,
        type: 'payment_method_setup',
      },
    });

    return { checkoutId: config.id };
  } catch (err) {
    console.error('[Billing] Failed to create setup checkout:', err);
    return {
      checkoutId: null,
      error: err instanceof Error ? err.message : 'Failed to create setup checkout',
    };
  }
}
