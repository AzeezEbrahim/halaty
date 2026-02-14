import { Webhooks } from '@polar-sh/nextjs';
import { createAdminClient } from '@workspace/supabase/server';
import { getTierFromProductId } from '@/lib/constants/polar';
import type { WebhookSubscriptionActivePayload } from '@polar-sh/sdk/models/components/webhooksubscriptionactivepayload';
import type { WebhookSubscriptionUpdatedPayload } from '@polar-sh/sdk/models/components/webhooksubscriptionupdatedpayload';
import type { WebhookSubscriptionCanceledPayload } from '@polar-sh/sdk/models/components/webhooksubscriptioncanceledpayload';
import type { WebhookSubscriptionRevokedPayload } from '@polar-sh/sdk/models/components/webhooksubscriptionrevokedpayload';

/**
 * Activate or upgrade a subscription based on Polar webhook data.
 * Used by both onSubscriptionActive and onSubscriptionUpdated.
 * Idempotent: safe to call multiple times with the same data.
 */
async function handleSubscriptionActivation(
  data: WebhookSubscriptionActivePayload['data'] | WebhookSubscriptionUpdatedPayload['data']
) {
  const tier = getTierFromProductId(data.productId);
  if (!tier) {
    console.error(`[Polar Webhook] Unknown product ID: ${data.productId}`);
    return;
  }

  // Resolve internal user ID from Polar customer's externalId
  const externalId = data.customer.externalId;
  if (!externalId) {
    console.error(`[Polar Webhook] No externalId on customer ${data.customerId}`);
    return;
  }

  const supabase = await createAdminClient();

  // Get tier limits from database function
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: limitsRows, error: limitsError } = await (supabase.rpc as any)(
    'get_tier_limits',
    { tier_name: tier }
  );

  const limits = Array.isArray(limitsRows) ? limitsRows[0] : limitsRows;
  if (limitsError || !limits) {
    console.error('[Polar Webhook] Failed to get tier limits:', limitsError);
    return;
  }

  // Update subscription with new tier, limits, and Polar IDs
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('subscriptions')
    .update({
      tier,
      status: 'active',
      polar_subscription_id: data.id,
      polar_customer_id: data.customerId,
      max_profiles: limits.max_profiles,
      max_records: limits.max_records,
      max_storage_bytes: limits.max_storage_bytes,
      max_case_studies: limits.max_case_studies,
      max_shares: limits.max_shares,
      max_documents: limits.max_documents,
      max_dicom_studies: limits.max_dicom_studies,
      max_ocr_pages_monthly: limits.max_ocr_pages_monthly,
      max_voice_minutes_monthly: limits.max_voice_minutes_monthly,
      max_case_study_records: limits.max_case_study_records,
      current_period_start: data.currentPeriodStart.toISOString(),
      current_period_end: data.currentPeriodEnd?.toISOString() ?? null,
      downgraded_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', externalId);

  if (updateError) {
    console.error('[Polar Webhook] Failed to update subscription:', updateError);
    return;
  }

  // Update AI credits: adjust remaining proportionally to the allocation change
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: currentCredits } = await (supabase as any)
    .from('ai_credits')
    .select('credits_remaining, credits_monthly_allocation')
    .eq('user_id', externalId)
    .gte('period_end', new Date().toISOString())
    .order('period_start', { ascending: false })
    .limit(1)
    .single();

  if (currentCredits) {
    const oldAllocation = currentCredits.credits_monthly_allocation ?? 0;
    const oldRemaining = currentCredits.credits_remaining ?? 0;
    const creditsUsed = Math.max(0, oldAllocation - oldRemaining);
    const newRemaining = Math.max(0, limits.ai_credits_monthly - creditsUsed);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('ai_credits')
      .update({
        credits_monthly_allocation: limits.ai_credits_monthly,
        credits_remaining: newRemaining,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', externalId)
      .gte('period_end', new Date().toISOString());
  }

  console.log(`[Polar Webhook] Subscription activated: user=${externalId} tier=${tier}`);
}

const webhookHandler = Webhooks({
  webhookSecret: process.env.POLAR_WEBHOOK_SECRET!,

  onSubscriptionActive: async (payload: WebhookSubscriptionActivePayload) => {
    await handleSubscriptionActivation(payload.data);
  },

  onSubscriptionUpdated: async (payload: WebhookSubscriptionUpdatedPayload) => {
    // Only process if subscription is active (plan change)
    if (payload.data.status === 'active') {
      await handleSubscriptionActivation(payload.data);
    }
  },

  onSubscriptionCanceled: async (payload: WebhookSubscriptionCanceledPayload) => {
    const externalId = payload.data.customer.externalId;
    if (!externalId) {
      console.error(`[Polar Webhook] No externalId on canceled subscription ${payload.data.id}`);
      return;
    }

    const supabase = await createAdminClient();

    // Mark as cancelled but keep current tier until period end
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('subscriptions')
      .update({
        status: 'cancelled',
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', externalId);

    console.log(`[Polar Webhook] Subscription canceled: user=${externalId}`);
  },

  onSubscriptionRevoked: async (payload: WebhookSubscriptionRevokedPayload) => {
    const externalId = payload.data.customer.externalId;
    if (!externalId) {
      console.error(`[Polar Webhook] No externalId on revoked subscription ${payload.data.id}`);
      return;
    }

    const supabase = await createAdminClient();

    // Get free tier limits
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: limitsRows } = await (supabase.rpc as any)(
      'get_tier_limits',
      { tier_name: 'free' }
    );

    const limits = Array.isArray(limitsRows) ? limitsRows[0] : limitsRows;
    if (!limits) {
      console.error('[Polar Webhook] Failed to get free tier limits');
      return;
    }

    // Downgrade to free tier, clear Polar IDs, set downgraded_at for grace period
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('subscriptions')
      .update({
        tier: 'free',
        status: 'active',
        polar_subscription_id: null,
        polar_customer_id: null,
        max_profiles: limits.max_profiles,
        max_records: limits.max_records,
        max_storage_bytes: limits.max_storage_bytes,
        max_case_studies: limits.max_case_studies,
        max_shares: limits.max_shares,
        max_documents: limits.max_documents,
        max_dicom_studies: limits.max_dicom_studies,
        max_ocr_pages_monthly: limits.max_ocr_pages_monthly,
        max_voice_minutes_monthly: limits.max_voice_minutes_monthly,
        max_case_study_records: limits.max_case_study_records,
        current_period_start: null,
        current_period_end: null,
        downgraded_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', externalId);

    // Reset AI credits to free tier
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('ai_credits')
      .update({
        credits_monthly_allocation: limits.ai_credits_monthly,
        credits_remaining: limits.ai_credits_monthly,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', externalId)
      .gte('period_end', new Date().toISOString());

    console.log(`[Polar Webhook] Subscription revoked, downgraded to free: user=${externalId}`);
  },
});

/**
 * Wrap the Polar webhook handler to gracefully handle unknown event types
 * (e.g., member.created) that the SDK doesn't support yet.
 */
export async function POST(request: Request) {
  try {
    return await webhookHandler(request as never);
  } catch (error) {
    // SDKValidationError for unknown event types — acknowledge so Polar stops retrying
    if (error instanceof Error && error.message.includes('Unknown event type')) {
      console.log(`[Polar Webhook] Ignoring unsupported event: ${error.cause || error.message}`);
      return new Response('OK', { status: 200 });
    }
    throw error;
  }
}
