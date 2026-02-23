import { Webhooks } from '@polar-sh/nextjs';
import { createAdminClient } from '@workspace/supabase/server';
import { getTierFromProductId } from '@/lib/constants/polar';
import type { WebhookSubscriptionCreatedPayload } from '@polar-sh/sdk/models/components/webhooksubscriptioncreatedpayload';
import type { WebhookSubscriptionActivePayload } from '@polar-sh/sdk/models/components/webhooksubscriptionactivepayload';
import type { WebhookSubscriptionUpdatedPayload } from '@polar-sh/sdk/models/components/webhooksubscriptionupdatedpayload';
import type { WebhookSubscriptionCanceledPayload } from '@polar-sh/sdk/models/components/webhooksubscriptioncanceledpayload';
import type { WebhookSubscriptionRevokedPayload } from '@polar-sh/sdk/models/components/webhooksubscriptionrevokedpayload';

/**
 * Resolve the internal users.id from the Polar customer data.
 * The externalId is set during checkout to the internal user ID, but may
 * become stale after a DB reset (Polar never updates it once set).
 * Falls back to email lookup when externalId doesn't match.
 */
async function resolveInternalUserId(
  supabase: Awaited<ReturnType<typeof createAdminClient>>,
  externalId: string,
  customerEmail?: string,
): Promise<string> {
  // 1. Direct match: externalId should be the internal users.id → check subscriptions table
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: directUser } = await (supabase as any)
    .from('subscriptions')
    .select('user_id')
    .eq('user_id', externalId)
    .single();

  if (directUser) return externalId;

  // 2. Fallback: externalId might be the users.id but no subscription row yet
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userById } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('id', externalId)
    .single();

  if (userById) {
    console.log(`[Polar Webhook] Found user by id=${externalId} (no subscription row matched)`);
    return userById.id;
  }

  // 3. Fallback: maybe externalId is the auth.users.id instead of internal users.id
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

  // 4. Fallback: externalId is stale (DB was reset) — resolve by customer email
  if (customerEmail) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: userByEmail } = await (supabase as any)
      .from('users')
      .select('id')
      .eq('email', customerEmail)
      .single();

    if (userByEmail) {
      console.log(`[Polar Webhook] Resolved stale externalId via email ${customerEmail} → internal ID ${userByEmail.id}`);
      return userByEmail.id;
    }
  }

  throw new Error(`No user found for externalId: ${externalId}${customerEmail ? ` or email: ${customerEmail}` : ''}`);
}

async function handleSubscriptionActivation(
  data: WebhookSubscriptionActivePayload['data'] | WebhookSubscriptionUpdatedPayload['data']
) {
  console.log(`[Polar Webhook] ▶ Processing activation:`, JSON.stringify({
    productId: data.productId,
    customerId: data.customerId,
    externalId: data.customer.externalId,
    status: data.status,
    subscriptionId: data.id,
  }));

  const tier = getTierFromProductId(data.productId);
  if (!tier) {
    console.error(`[Polar Webhook] ✗ Unknown product ID: ${data.productId}. Check POLAR_PRODUCT_* env vars.`);
    console.error(`[Polar Webhook]   Env vars: BASIC_MONTHLY=${process.env.POLAR_PRODUCT_BASIC_MONTHLY ? '✓' : '✗'} BASIC_YEARLY=${process.env.POLAR_PRODUCT_BASIC_YEARLY ? '✓' : '✗'} FAMILY_MONTHLY=${process.env.POLAR_PRODUCT_FAMILY_MONTHLY ? '✓' : '✗'} FAMILY_YEARLY=${process.env.POLAR_PRODUCT_FAMILY_YEARLY ? '✓' : '✗'}`);
    return;
  }
  console.log(`[Polar Webhook]   Tier resolved: ${tier}`);

  const externalId = data.customer.externalId;
  if (!externalId) {
    console.error(`[Polar Webhook] ✗ No externalId on customer ${data.customerId}`);
    return;
  }

  const supabase = await createAdminClient();

  let userId: string;
  try {
    userId = await resolveInternalUserId(supabase, externalId, data.customer.email);
  } catch (err) {
    console.error(`[Polar Webhook] ✗ ${(err as Error).message}`);
    return;
  }
  console.log(`[Polar Webhook]   User resolved: ${userId}`);

  // Get tier limits from database function
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: limitsRows, error: limitsError } = await (supabase.rpc as any)(
    'get_tier_limits',
    { tier_name: tier }
  );

  const limits = Array.isArray(limitsRows) ? limitsRows[0] : limitsRows;
  if (limitsError || !limits) {
    console.error('[Polar Webhook] ✗ Failed to get tier limits:', limitsError);
    return;
  }
  console.log(`[Polar Webhook]   Tier limits loaded: max_profiles=${limits.max_profiles}`);

  // Update subscription with new tier, limits, and Polar IDs
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError, count } = await (supabase as any)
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
    .eq('user_id', userId)
    .select('id', { count: 'exact', head: true });

  if (updateError) {
    console.error('[Polar Webhook] ✗ Failed to update subscription:', updateError);
    return;
  }

  if (count === 0) {
    console.error(`[Polar Webhook] ✗ Update matched 0 rows for user_id=${userId}. Subscription row may not exist.`);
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

  console.log(`[Polar Webhook] ✓ Subscription activated: user=${userId} tier=${tier} rows=${count}`);
}

const webhookHandler = Webhooks({
  webhookSecret: process.env.POLAR_WEBHOOK_SECRET!,

  onSubscriptionCreated: async (payload: WebhookSubscriptionCreatedPayload) => {
    console.log(`[Polar Webhook] Event: subscription.created status=${payload.data.status}`);
    if (payload.data.status === 'active') {
      await handleSubscriptionActivation(payload.data);
    } else {
      console.log(`[Polar Webhook] Waiting for activation (status=${payload.data.status})`);
    }
  },

  onSubscriptionActive: async (payload: WebhookSubscriptionActivePayload) => {
    console.log(`[Polar Webhook] Event: subscription.active`);
    await handleSubscriptionActivation(payload.data);
  },

  onSubscriptionUpdated: async (payload: WebhookSubscriptionUpdatedPayload) => {
    console.log(`[Polar Webhook] Event: subscription.updated status=${payload.data.status}`);
    if (payload.data.status === 'active') {
      await handleSubscriptionActivation(payload.data);
    }
  },

  onSubscriptionCanceled: async (payload: WebhookSubscriptionCanceledPayload) => {
    console.log(`[Polar Webhook] Event: subscription.canceled`);
    const externalId = payload.data.customer.externalId;
    if (!externalId) {
      console.error(`[Polar Webhook] ✗ No externalId on canceled subscription ${payload.data.id}`);
      return;
    }

    const supabase = await createAdminClient();

    let userId: string;
    try {
      userId = await resolveInternalUserId(supabase, externalId, payload.data.customer.email);
    } catch (err) {
      console.error(`[Polar Webhook] ✗ ${(err as Error).message}`);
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

    console.log(`[Polar Webhook] ✓ Subscription canceled: user=${userId}`);
  },

  onSubscriptionRevoked: async (payload: WebhookSubscriptionRevokedPayload) => {
    console.log(`[Polar Webhook] Event: subscription.revoked`);
    const externalId = payload.data.customer.externalId;
    if (!externalId) {
      console.error(`[Polar Webhook] ✗ No externalId on revoked subscription ${payload.data.id}`);
      return;
    }

    const supabase = await createAdminClient();

    let userId: string;
    try {
      userId = await resolveInternalUserId(supabase, externalId, payload.data.customer.email);
    } catch (err) {
      console.error(`[Polar Webhook] ✗ ${(err as Error).message}`);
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
      console.error('[Polar Webhook] ✗ Failed to get free tier limits');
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
        console.error('[Polar Webhook] ✗ Failed to revoke shares:', revokeError);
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

    console.log(`[Polar Webhook] ✓ Subscription revoked, downgraded to free: user=${userId}`);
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
    const message = error instanceof Error ? error.message : String(error);
    // SDKValidationError for unknown event types — acknowledge so Polar stops retrying
    if (message.includes('Unknown event type') || message.includes('Failed to parse event')) {
      console.log(`[Polar Webhook] Ignoring unsupported/unparseable event: ${message}`);
      return new Response('OK', { status: 200 });
    }
    console.error(`[Polar Webhook] ✗ Unhandled error:`, error);
    throw error;
  }
}
