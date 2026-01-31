import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';

export type Subscription = Tables<'subscriptions'>;

export async function getUserSubscription(
  userId: string
): Promise<Subscription | null> {
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error) {
    console.error('Error fetching subscription:', error);
    return null;
  }

  return data;
}
