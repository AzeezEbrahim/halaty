import { Webhooks } from '@polar-sh/nextjs';
import { createAdminClient } from '@workspace/supabase/server';
import { getTierFromProductId } from '@/lib/constants/polar';
import type { WebhookSubscriptionCreatedPayload } from '@polar-sh/sdk/models/components/webhooksubscriptioncreatedpayload';
import type { WebhookSubscriptionActivePayload } from '@polar-sh/sdk/models/components/webhooksubscriptionactivepayload';
import type { WebhookSubscriptionUpdatedPayload } from '@polar-sh/sdk/models/components/webhooksubscriptionupdatedpayload';
import type { WebhookSubscriptionCanceledPayload } from '@polar-sh/sdk/models/components/webhooksubscriptioncanceledpayload';
import type { WebhookSubscriptionRevokedPayload } from '@polar-sh/sdk/models/components/webhooksubscriptionrevokedpayload';

/**
 * Activate or upgrade a subscription based on Polar webhook data.
 * Used by both onSubscriptionActive and onSubscriptionUpdated.
 * Idempotent: safe to call multiple times with the same data.
 */
async function resolveInternalUserId(supabase: Awaited<ReturnType<typeof createAdminClient>>, externalId: string): Promise<string> {
  // externalId from Polar should already be the internal users.id (set during checkout)
  // But verify it exists — if not, try looking up by external_auth_id as a fallback
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: directUser } = await (supabase as any)
    .from('subscriptions')
    .select('user_id')
    .eq('user_id', externalId)
    .single();

  if (directUser) return externalId;

  // Fallback: maybe externalId is the auth.users.id instead of internal users.id
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userByAuth } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', externalId)
    .single();

  if (userByAuth) {
    console.log(`[Polar Webhook] Resolved auth ID ${externalId} → internal ID ${userByAuth.id}`);
    return userByAuth.id;
  }

  throw new Error(`No user found for ID: ${externalId}`);
}

async function handleSubscriptionActivation(
  data: WebhookSubscriptionActivePayload['data'] | WebhookSubscriptionUpdatedPayload['data']
) {
  console.log(`[Polar Webhook] Processing activation: productId=${data.productId} customerId=${data.customerId} externalId=${data.customer.externalId}`);

  const tier = getTierFromProductId(data.productId);
  if (!tier) {
    console.error(`[Polar Webhook] Unknown product ID: ${data.productId}. Check POLAR_PRODUCT_* env vars.`);
    return;
  }

  // Resolve internal user ID from Polar customer's externalId
  const externalId = data.customer.externalId;
  if (!externalId) {
    console.error(`[Polar Webhook] No externalId on customer ${data.customerId}`);
    return;
  }

  const supabase = await createAdminClient();

  // Resolve the correct internal user ID
  let userId: string;
  try {
    userId = await resolveInternalUserId(supabase, externalId);
  } catch (err) {
    console.error(`[Polar Webhook] ${(err as Error).message}`);
    return;
  }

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
      max_storage_bytes: limits.max_storage_bytes,
      max_case_studies: limits.max_case_studies,
      max_shares: limits.max_shares,
      max_documents: limits.max_documents,
      max_dicom_studies: limits.max_dicom_studies,
      max_ocr_pages_monthly: limits.max_ocr_pages_monthly,
      max_voice_note_duration_seconds: limits.max_voice_note_duration_seconds,
      max_case_study_records: limits.max_case_study_records,
      max_voice_notes: limits.max_voice_notes,
      max_medications: limits.max_medications,
      current_period_start: data.currentPeriodStart.toISOString(),
      current_period_end: data.currentPeriodEnd?.toISOString() ?? null,
      downgraded_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId);

  if (updateError) {
    console.error('[Polar Webhook] Failed to update subscription:', updateError);
    return;
  }

  // Update AI credits: adjust remaining proportionally to the allocation change
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: currentCredits } = await (supabase as any)
    .from('ai_credits')
    .select('credits_remaining, credits_monthly_allocation')
    .eq('user_id', userId)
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
      .eq('user_id', userId)
      .gte('period_end', new Date().toISOString());
  }

  console.log(`[Polar Webhook] Subscription activated: user=${userId} tier=${tier}`);
}

const webhookHandler = Webhooks({
  webhookSecret: process.env.POLAR_WEBHOOK_SECRET!,

  onSubscriptionCreated: async (payload: WebhookSubscriptionCreatedPayload) => {
    // For immediate payments, the subscription may already be active on creation
    if (payload.data.status === 'active') {
      await handleSubscriptionActivation(payload.data);
    } else {
      console.log(`[Polar Webhook] Subscription created with status=${payload.data.status}, waiting for activation`);
    }
  },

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

    let userId: string;
    try {
      userId = await resolveInternalUserId(supabase, externalId);
    } catch (err) {
      console.error(`[Polar Webhook] ${(err as Error).message}`);
      return;
    }

    // Mark as cancelled but keep current tier until period end
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('subscriptions')
      .update({
        status: 'cancelled',
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);

    console.log(`[Polar Webhook] Subscription canceled: user=${userId}`);
  },

  onSubscriptionRevoked: async (payload: WebhookSubscriptionRevokedPayload) => {
    const externalId = payload.data.customer.externalId;
    if (!externalId) {
      console.error(`[Polar Webhook] No externalId on revoked subscription ${payload.data.id}`);
      return;
    }

    const supabase = await createAdminClient();

    let userId: string;
    try {
      userId = await resolveInternalUserId(supabase, externalId);
    } catch (err) {
      console.error(`[Polar Webhook] ${(err as Error).message}`);
      return;
    }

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
        max_storage_bytes: limits.max_storage_bytes,
        max_case_studies: limits.max_case_studies,
        max_shares: limits.max_shares,
        max_documents: limits.max_documents,
        max_dicom_studies: limits.max_dicom_studies,
        max_ocr_pages_monthly: limits.max_ocr_pages_monthly,
        max_voice_note_duration_seconds: limits.max_voice_note_duration_seconds,
        max_case_study_records: limits.max_case_study_records,
        max_voice_notes: limits.max_voice_notes,
        max_medications: limits.max_medications,
        current_period_start: null,
        current_period_end: null,
        downgraded_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId);

    // Reset AI credits to free tier
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('ai_credits')
      .update({
        credits_monthly_allocation: limits.ai_credits_monthly,
        credits_remaining: limits.ai_credits_monthly,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .gte('period_end', new Date().toISOString());

    // Revoke all active shares for this user
    // First get user's case study IDs
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: userCaseStudies } = await (supabase as any)
      .from('case_studies')
      .select('id')
      .eq('created_by_user_id', userId);

    if (userCaseStudies && userCaseStudies.length > 0) {
      const caseStudyIds = userCaseStudies.map((cs: { id: string }) => cs.id);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error: revokeError } = await (supabase as any)
        .from('shares')
        .update({ status: 'revoked', updated_at: new Date().toISOString() })
        .in('case_study_id', caseStudyIds)
        .eq('status', 'active');

      if (revokeError) {
        console.error('[Polar Webhook] Failed to revoke shares:', revokeError);
      } else {
        console.log(`[Polar Webhook] Revoked all active shares for user=${userId}`);
      }
    }

    // Create notification for the user about the downgrade
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('notifications')
      .insert({
        user_id: userId,
        type: 'subscription',
        priority: 'high',
        title: 'Your subscription has ended',
        message: 'Your plan has been downgraded to Free. Some features may be limited. Visit the Usage page to review your current limits.',
        reference_type: 'subscription',
      });

    console.log(`[Polar Webhook] Subscription revoked, downgraded to free: user=${userId}`);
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
