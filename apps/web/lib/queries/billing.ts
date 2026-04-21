import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';

export type BillingUser = Tables<'users'>;
export type BillingSubscription = Tables<'subscriptions'> & {
  billing_member_id?: string | null;
};

export interface CurrentBillingContext {
  user: BillingUser;
  subscription: BillingSubscription | null;
}

export async function getCurrentBillingContext(): Promise<CurrentBillingContext | null> {
  const supabase = await createServerClient();

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return null;
  }

  const { data: userData } = await supabase
    .from('users')
    .select('*')
    .eq('external_auth_id', authUser.id)
    .single();

  const user = userData as BillingUser | null;

  if (!user) {
    return null;
  }

  const { data: subscription } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  return {
    user,
    subscription,
  };
}
