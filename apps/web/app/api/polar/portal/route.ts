import { CustomerPortal } from '@polar-sh/nextjs';
import { createServerClient } from '@workspace/supabase/server';

export const GET = CustomerPortal({
  accessToken: process.env.POLAR_ACCESS_TOKEN!,
  server: process.env.NODE_ENV === 'production' ? 'production' : 'sandbox',
  returnUrl: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/settings/billing`,
  getCustomerId: async () => {
    const supabase = await createServerClient();

    // Get current auth user
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');

    // Resolve internal user ID
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: userId } = await (supabase.rpc as any)('get_current_user_id');
    if (!userId) throw new Error('User not found');

    // Get Polar customer ID from subscription
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: subscription } = await (supabase as any)
      .from('subscriptions')
      .select('polar_customer_id')
      .eq('user_id', userId)
      .single();

    if (!subscription?.polar_customer_id) {
      throw new Error('No Polar customer ID found. Complete a checkout first.');
    }

    return subscription.polar_customer_id;
  },
});
