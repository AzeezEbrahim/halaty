'use server';

/**
 * Polar.sh Server Actions
 *
 * Build checkout URLs for client-side redirects.
 * Cancel subscriptions and fetch orders/invoices via Polar admin SDK.
 */

import { revalidatePath } from 'next/cache';
import { createServerClient, createAdminClient } from '@workspace/supabase/server';
import { getProductId } from '@/lib/constants/polar';
import { getPolar } from '@/lib/polar';
import type { SubscriptionTier } from '@/lib/constants/pricing';

type BillingCycle = 'monthly' | 'yearly';

export interface OrderItem {
  id: string;
  createdAt: string;
  amount: number;
  currency: string;
  status: string;
  productName: string;
  invoiceNumber: string;
}

/**
 * Create a Polar checkout session and return the checkout URL.
 * Calls Polar's API directly from the server action — avoids routing
 * through /api/polar/checkout which can lose the auth session due to
 * middleware token rotation during the redirect chain.
 */
export async function getCheckoutUrl(
  tier: SubscriptionTier,
  billingCycle: BillingCycle
): Promise<{ url: string | null; error?: string }> {
  const productId = getProductId(tier, billingCycle);
  if (!productId) {
    return { url: null, error: 'Invalid plan selection' };
  }

  const supabase = await createServerClient();

  // Get current auth user
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { url: null, error: 'Not authenticated' };
  }

  // Resolve internal user ID
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userId } = await (supabase.rpc as any)('get_current_user_id');
  if (!userId) {
    return { url: null, error: 'User not found' };
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const successUrl = new URL(`${baseUrl}/dashboard/settings/billing/success`);
  successUrl.searchParams.set('checkoutId', '{CHECKOUT_ID}');

  try {
    const result = await getPolar().checkouts.create({
      products: [productId],
      successUrl: decodeURI(successUrl.toString()),
      externalCustomerId: userId,
      customerEmail: user.email ?? undefined,
    });

    return { url: result.url };
  } catch (error) {
    console.error('[Polar] Failed to create checkout:', error);

    // Extract user-friendly message from Polar validation errors
    let message = 'Failed to create checkout';
    if (error instanceof Error) {
      try {
        // Polar SDK errors include a body$ with JSON details
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const body = (error as any).body$;
        if (body) {
          const parsed = typeof body === 'string' ? JSON.parse(body) : body;
          if (Array.isArray(parsed?.detail)) {
            // Get the first human-readable validation message
            message = parsed.detail[0]?.msg ?? error.message;
          }
        }
      } catch {
        message = error.message;
      }
    }

    return { url: null, error: message };
  }
}

/**
 * Get the Polar customer portal URL for payment method management.
 * Calls Polar's API directly from the server action — avoids routing
 * through an API route which can lose the auth session due to
 * middleware token rotation during the redirect chain.
 */
export async function getPortalUrl(): Promise<{ url: string | null; error?: string }> {
  const supabase = await createServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { url: null, error: 'Not authenticated' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userId } = await (supabase.rpc as any)('get_current_user_id');
  if (!userId) {
    return { url: null, error: 'User not found' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (supabase as any)
    .from('subscriptions')
    .select('polar_customer_id')
    .eq('user_id', userId)
    .single();

  if (!subscription?.polar_customer_id) {
    return { url: null, error: 'No active subscription found' };
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

  try {
    const session = await getPolar().customerSessions.create({
      customerId: subscription.polar_customer_id,
      returnUrl: `${baseUrl}/dashboard/settings/billing`,
    });

    return { url: session.customerPortalUrl };
  } catch (error) {
    console.error('[Polar] Failed to create customer session:', error);
    return { url: null, error: 'Failed to open customer portal' };
  }
}

/**
 * Cancel the current user's subscription at period end via the Polar admin SDK.
 * Updates local DB immediately and revalidates the billing page.
 * The webhook serves as a reconciliation mechanism for edge cases.
 */
export async function cancelSubscription(): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: 'Not authenticated' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userId } = await (supabase.rpc as any)('get_current_user_id');
  if (!userId) {
    return { success: false, error: 'User not found' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (supabase as any)
    .from('subscriptions')
    .select('polar_subscription_id')
    .eq('user_id', userId)
    .single();

  if (!subscription?.polar_subscription_id) {
    return { success: false, error: 'No active subscription found' };
  }

  try {
    await getPolar().subscriptions.update({
      id: subscription.polar_subscription_id as string,
      subscriptionUpdate: {
        cancelAtPeriodEnd: true,
      },
    });

    // Update local DB — this is the authoritative write for user-initiated cancellation.
    // The webhook is a reconciliation fallback, not the primary path.
    const adminClient = await createAdminClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (adminClient as any)
      .from('subscriptions')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('user_id', userId);

    revalidatePath('/dashboard/settings/billing');

    return { success: true };
  } catch (err) {
    console.error('Failed to cancel subscription via Polar:', err);
    return { success: false, error: 'Failed to cancel subscription' };
  }
}

/**
 * Fetch the current user's order history from Polar.
 */
export async function getOrders(): Promise<{ orders: OrderItem[]; error?: string }> {
  const supabase = await createServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { orders: [], error: 'Not authenticated' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userId } = await (supabase.rpc as any)('get_current_user_id');
  if (!userId) {
    return { orders: [], error: 'User not found' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (supabase as any)
    .from('subscriptions')
    .select('polar_customer_id')
    .eq('user_id', userId)
    .single();

  if (!subscription?.polar_customer_id) {
    return { orders: [] };
  }

  try {
    const result = await getPolar().orders.list({
      customerId: subscription.polar_customer_id,
      sorting: ['-created_at'],
      limit: 50,
    });

    const orders: OrderItem[] = result.result.items.map((order) => ({
      id: order.id,
      createdAt: order.createdAt.toISOString(),
      amount: order.totalAmount,
      currency: order.currency,
      status: order.status,
      productName: order.product?.name ?? 'Halaty',
      invoiceNumber: order.invoiceNumber,
    }));

    return { orders };
  } catch (err) {
    console.error('Failed to fetch orders from Polar:', err);
    return { orders: [], error: 'Failed to fetch orders' };
  }
}

/**
 * Update the current user's subscription to a different product via the Polar admin SDK.
 * Used for upgrades/changes when a subscription already exists (checkout would fail).
 */
export async function updateSubscriptionProduct(
  tier: SubscriptionTier,
  billingCycle: 'monthly' | 'yearly'
): Promise<{ success: boolean; error?: string }> {
  const productId = getProductId(tier, billingCycle);
  if (!productId) {
    return { success: false, error: 'Invalid plan selection' };
  }

  const supabase = await createServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: 'Not authenticated' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userId } = await (supabase.rpc as any)('get_current_user_id');
  if (!userId) {
    return { success: false, error: 'User not found' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (supabase as any)
    .from('subscriptions')
    .select('polar_subscription_id')
    .eq('user_id', userId)
    .single();

  if (!subscription?.polar_subscription_id) {
    return { success: false, error: 'No active subscription found' };
  }

  try {
    await getPolar().subscriptions.update({
      id: subscription.polar_subscription_id as string,
      subscriptionUpdate: {
        productId,
        prorationBehavior: 'invoice',
      },
    });
    return { success: true };
  } catch (err) {
    console.error('Failed to update subscription product via Polar:', err);
    return { success: false, error: 'Failed to update subscription' };
  }
}

/**
 * Uncancel a subscription that was set to cancel at period end.
 * Updates local DB immediately and revalidates the billing page.
 * The webhook serves as a reconciliation mechanism for edge cases.
 */
export async function uncancelSubscription(): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, error: 'Not authenticated' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userId } = await (supabase.rpc as any)('get_current_user_id');
  if (!userId) {
    return { success: false, error: 'User not found' };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (supabase as any)
    .from('subscriptions')
    .select('polar_subscription_id')
    .eq('user_id', userId)
    .single();

  if (!subscription?.polar_subscription_id) {
    return { success: false, error: 'No active subscription found' };
  }

  try {
    await getPolar().subscriptions.update({
      id: subscription.polar_subscription_id as string,
      subscriptionUpdate: {
        cancelAtPeriodEnd: false,
      },
    });

    // Update local DB — this is the authoritative write for user-initiated resume.
    // The webhook is a reconciliation fallback, not the primary path.
    const adminClient = await createAdminClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (adminClient as any)
      .from('subscriptions')
      .update({ status: 'active', updated_at: new Date().toISOString() })
      .eq('user_id', userId);

    revalidatePath('/dashboard/settings/billing');

    return { success: true };
  } catch (err) {
    console.error('Failed to uncancel subscription via Polar:', err);
    return { success: false, error: 'Failed to reactivate subscription' };
  }
}

/**
 * Get the invoice URL for a specific order.
 */
export async function getOrderInvoice(
  orderId: string
): Promise<{ url: string | null; error?: string }> {
  try {
    const invoice = await getPolar().orders.invoice({ id: orderId });
    return { url: invoice.url };
  } catch (err) {
    console.error('Failed to fetch invoice from Polar:', err);
    return { url: null, error: 'Failed to fetch invoice' };
  }
}
