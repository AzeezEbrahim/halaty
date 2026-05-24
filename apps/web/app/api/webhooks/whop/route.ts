import { createAdminClient } from '@workspace/supabase/server';
import { getWhop } from '@/lib/whop';
import { getTierFromPlanId } from '@/lib/constants/whop';
import {
  getWhopBillingIdentifiersFromMembership,
  getWhopBillingIdentifiersFromPayment,
  getWhopBillingIdentifiersFromSetupIntent,
  syncSubscriptionWhopBillingIdentifiers,
} from '@/lib/whop-billing';
import type { Membership, Payment, SetupIntent } from '@whop/sdk/resources';

// ---------------------------------------------------------------------------
// User resolution
// ---------------------------------------------------------------------------

/**
 * Resolve the internal users.id from Whop membership data.
 * Primary: metadata.internal_user_id (set during checkout)
 * Fallback: billing IDs → email lookup
 */
async function resolveInternalUserIdFromHints(
  supabase: Awaited<ReturnType<typeof createAdminClient>>,
  options: {
    internalUserId?: unknown;
    membershipId?: string | null;
    customerId?: string | null;
    memberId?: string | null;
    email?: string | null;
  }
): Promise<string> {
  const { internalUserId, membershipId, customerId, memberId, email } = options;

  if (typeof internalUserId === 'string' && internalUserId) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: userById } = await (supabase as any)
      .from('users')
      .select('id')
      .eq('id', internalUserId)
      .single();

    if (userById) {
      return userById.id;
    }
  }

  if (membershipId) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: subByProvider } = await (supabase as any)
      .from('subscriptions')
      .select('user_id')
      .eq('billing_provider_id', membershipId)
      .single();

    if (subByProvider) {
      return subByProvider.user_id;
    }
  }

  if (customerId) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: subByCustomer } = await (supabase as any)
      .from('subscriptions')
      .select('user_id')
      .eq('billing_customer_id', customerId)
      .single();

    if (subByCustomer) {
      return subByCustomer.user_id;
    }
  }

  if (memberId) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: subByMember } = await (supabase as any)
      .from('subscriptions')
      .select('user_id')
      .eq('billing_member_id', memberId)
      .single();

    if (subByMember) {
      return subByMember.user_id;
    }
  }

  if (email) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: userByEmail } = await (supabase as any)
      .from('users')
      .select('id')
      .eq('email', email)
      .single();

    if (userByEmail) {
      // Don't log the email (PII) — the internal user id is enough to debug.
      console.log(`[Whop Webhook] Resolved user via email → ${userByEmail.id}`);
      return userByEmail.id;
    }
  }

  throw new Error(
    `No user found${membershipId ? ` for membership=${membershipId}` : ''}${email ? ` email=${email}` : ''}`
  );
}

async function resolveInternalUserId(
  supabase: Awaited<ReturnType<typeof createAdminClient>>,
  membership: Membership,
): Promise<string> {
  return resolveInternalUserIdFromHints(supabase, {
    internalUserId: membership.metadata?.internal_user_id,
    membershipId: membership.id,
    customerId: membership.user?.id ?? null,
    memberId: membership.member?.id ?? null,
    email: membership.user?.email ?? null,
  });
}

async function findSubscriptionByBillingIdentifiers(
  supabase: Awaited<ReturnType<typeof createAdminClient>>,
  identifiers: {
    membershipId?: string | null;
    customerId?: string | null;
    memberId?: string | null;
  }
) {
  const lookups: Array<[keyof typeof identifiers, string | null | undefined]> = [
    ['membershipId', identifiers.membershipId],
    ['customerId', identifiers.customerId],
    ['memberId', identifiers.memberId],
  ];

  for (const [key, value] of lookups) {
    if (!value) {
      continue;
    }

    const column =
      key === 'membershipId'
        ? 'billing_provider_id'
        : key === 'customerId'
          ? 'billing_customer_id'
          : 'billing_member_id';

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: subscription } = await (supabase as any)
      .from('subscriptions')
      .select('id, user_id, status')
      .eq(column, value)
      .single();

    if (subscription) {
      return subscription as { id: string; user_id: string; status: string };
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Event handlers
// ---------------------------------------------------------------------------

async function handleMembershipActivated(membership: Membership) {
  console.log(`[Whop Webhook] ▶ membership.activated:`, JSON.stringify({
    membershipId: membership.id,
    planId: membership.plan.id,
    userId: membership.user?.id,
    status: membership.status,
  }));

  const tier = getTierFromPlanId(membership.plan.id);
  if (!tier) {
    console.error(`[Whop Webhook] ✗ Unknown plan ID: ${membership.plan.id}`);
    return;
  }

  const supabase = await createAdminClient();

  let userId: string;
  try {
    userId = await resolveInternalUserId(supabase, membership);
  } catch (err) {
    console.error(`[Whop Webhook] ✗ ${(err as Error).message}`);
    return;
  }
  console.log(`[Whop Webhook]   User resolved: ${userId}, tier: ${tier}`);

  // Get tier limits from database function
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: limitsRows, error: limitsError } = await (supabase.rpc as any)(
    'get_tier_limits',
    { tier_name: tier }
  );

  const limits = Array.isArray(limitsRows) ? limitsRows[0] : limitsRows;
  if (limitsError || !limits) {
    console.error('[Whop Webhook] ✗ Failed to get tier limits:', limitsError);
    return;
  }

  const whopIdentifiers = getWhopBillingIdentifiersFromMembership(membership);

  // Update subscription with new tier, limits, and Whop IDs
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError, count } = await (supabase as any)
    .from('subscriptions')
    .update({
      tier,
      status: membership.status === 'trialing' ? 'trialing' : 'active',
      ...whopIdentifiers,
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
      current_period_start: membership.renewal_period_start ?? null,
      current_period_end: membership.renewal_period_end ?? null,
      downgraded_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .select('id', { count: 'exact', head: true });

  if (updateError) {
    console.error('[Whop Webhook] ✗ Failed to update subscription:', updateError);
    return;
  }

  if (count === 0) {
    console.error(`[Whop Webhook] ✗ Update matched 0 rows for user_id=${userId}`);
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

  console.log(`[Whop Webhook] ✓ Subscription activated: user=${userId} tier=${tier}`);
}

async function handleMembershipDeactivated(membership: Membership) {
  console.log(`[Whop Webhook] ▶ membership.deactivated: ${membership.id}`);

  const supabase = await createAdminClient();

  let userId: string;
  try {
    userId = await resolveInternalUserId(supabase, membership);
  } catch (err) {
    console.error(`[Whop Webhook] ✗ ${(err as Error).message}`);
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
    console.error('[Whop Webhook] ✗ Failed to get free tier limits');
    return;
  }

  // Downgrade to free tier, clear billing IDs, set downgraded_at for grace period
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (supabase as any)
    .from('subscriptions')
    .update({
      tier: 'free',
      status: 'active',
      billing_provider_id: null,
      billing_customer_id: null,
      billing_member_id: null,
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
      console.error('[Whop Webhook] ✗ Failed to revoke shares:', revokeError);
    } else {
      console.log(`[Whop Webhook] Revoked all active shares for user=${userId}`);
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

  console.log(`[Whop Webhook] ✓ Subscription deactivated, downgraded to free: user=${userId}`);
}

async function handleCancelAtPeriodEndChanged(membership: Membership) {
  console.log(`[Whop Webhook] ▶ membership.cancel_at_period_end_changed: cancel_at_period_end=${membership.cancel_at_period_end}`);

  const supabase = await createAdminClient();

  let userId: string;
  try {
    userId = await resolveInternalUserId(supabase, membership);
  } catch (err) {
    console.error(`[Whop Webhook] ✗ ${(err as Error).message}`);
    return;
  }

  const newStatus = membership.cancel_at_period_end ? 'cancelled' : 'active';
  const whopIdentifiers = getWhopBillingIdentifiersFromMembership(membership);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (supabase as any)
    .from('subscriptions')
    .update({
      ...whopIdentifiers,
      status: newStatus,
      current_period_start: membership.renewal_period_start ?? null,
      current_period_end: membership.renewal_period_end ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId);

  console.log(`[Whop Webhook] ✓ Status updated to ${newStatus} for user=${userId}`);
}

async function handlePaymentFailed(payment: Payment) {
  console.log(`[Whop Webhook] ▶ payment.failed: ${payment.id}`);

  if (!payment.membership) {
    console.log('[Whop Webhook] No membership on payment, skipping');
    return;
  }

  const supabase = await createAdminClient();
  const whopIdentifiers = getWhopBillingIdentifiersFromPayment(payment);
  const sub =
    (await findSubscriptionByBillingIdentifiers(supabase, {
      membershipId: payment.membership.id,
      customerId: whopIdentifiers.billing_customer_id,
      memberId: whopIdentifiers.billing_member_id,
    })) ??
    null;

  if (!sub) {
    console.error(`[Whop Webhook] ✗ No subscription found for membership=${payment.membership.id}`);
    return;
  }

  await syncSubscriptionWhopBillingIdentifiers(sub.id, whopIdentifiers);

  // Only mark past_due if currently active
  if (sub.status === 'active') {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any)
      .from('subscriptions')
      .update({
        status: 'past_due',
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', sub.user_id);
  }

  // Create notification
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (supabase as any)
    .from('notifications')
    .insert({
      user_id: sub.user_id,
      type: 'subscription',
      priority: 'high',
      title: 'Payment failed',
      message: 'Your subscription payment failed. Please update your payment method to avoid losing access.',
      reference_type: 'subscription',
    });

  console.log(`[Whop Webhook] ✓ Marked past_due + notified user=${sub.user_id}`);
}

async function handlePaymentSucceeded(payment: Payment) {
  console.log(`[Whop Webhook] ▶ payment.succeeded: ${payment.id}`);

  const supabase = await createAdminClient();
  const whopIdentifiers = getWhopBillingIdentifiersFromPayment(payment);

  const sub =
    (await findSubscriptionByBillingIdentifiers(supabase, {
      membershipId: whopIdentifiers.billing_provider_id,
      customerId: whopIdentifiers.billing_customer_id,
      memberId: whopIdentifiers.billing_member_id,
    })) ??
    null;

  if (!sub) {
    console.error(
      `[Whop Webhook] ✗ No subscription found for payment=${payment.id} membership=${payment.membership?.id ?? 'n/a'}`
    );
    return;
  }

  await syncSubscriptionWhopBillingIdentifiers(sub.id, whopIdentifiers);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (supabase as any)
    .from('subscriptions')
    .update({
      status: payment.membership?.status === 'trialing' ? 'trialing' : 'active',
      updated_at: new Date().toISOString(),
    })
    .eq('id', sub.id);

  console.log(`[Whop Webhook] ✓ Payment recorded for user=${sub.user_id}`);
}

async function handleSetupIntentSucceeded(setupIntent: SetupIntent) {
  console.log(`[Whop Webhook] ▶ setup_intent.succeeded: ${setupIntent.id}`);

  const supabase = await createAdminClient();

  let userId: string;
  try {
    userId = await resolveInternalUserIdFromHints(supabase, {
      internalUserId: setupIntent.metadata?.internal_user_id,
      customerId: setupIntent.member?.user?.id ?? null,
      memberId: setupIntent.member?.id ?? null,
      email: setupIntent.member?.user?.email ?? null,
    });
  } catch (err) {
    console.error(`[Whop Webhook] ✗ ${(err as Error).message}`);
    return;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: subscription } = await (supabase as any)
    .from('subscriptions')
    .select('id')
    .eq('user_id', userId)
    .single();

  if (!subscription) {
    console.error(`[Whop Webhook] ✗ No subscription found for user=${userId}`);
    return;
  }

  await syncSubscriptionWhopBillingIdentifiers(
    subscription.id,
    getWhopBillingIdentifiersFromSetupIntent(setupIntent)
  );

  console.log(`[Whop Webhook] ✓ Saved payment method identifiers synced for user=${userId}`);
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

export async function POST(request: Request) {
  const whop = getWhop();
  const body = await request.text();
  const headers = Object.fromEntries(request.headers);

  // Verify webhook signature
  let event;
  try {
    event = whop.webhooks.unwrap(body, { headers });
  } catch (err) {
    console.error('[Whop Webhook] ✗ Signature verification failed:', err);
    return new Response('Invalid signature', { status: 401 });
  }

  // Atomic idempotency gate: INSERT first, skip if duplicate (prevents TOCTOU race)
  const supabase = await createAdminClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: idempotencyError } = await (supabase as any)
    .from('billing_webhook_events')
    .insert({
      event_id: event.id,
      event_type: event.type,
      payload: JSON.parse(body),
    });

  if (idempotencyError) {
    // PK conflict = already processed; any other error = log and skip
    if (idempotencyError.code === '23505') {
      console.log(`[Whop Webhook] Skipping duplicate event: ${event.id}`);
      return new Response('Already processed', { status: 200 });
    }
    console.error('[Whop Webhook] Idempotency insert error:', idempotencyError);
  }

  console.log(`[Whop Webhook] Processing event: ${event.type} (${event.id})`);

  // Process by event type
  try {
    switch (event.type) {
      case 'membership.activated':
        await handleMembershipActivated(event.data);
        break;
      case 'membership.deactivated':
        await handleMembershipDeactivated(event.data);
        break;
      case 'membership.cancel_at_period_end_changed':
        await handleCancelAtPeriodEndChanged(event.data);
        break;
      case 'setup_intent.succeeded':
        await handleSetupIntentSucceeded(event.data);
        break;
      case 'payment.succeeded':
        await handlePaymentSucceeded(event.data);
        break;
      case 'payment.failed':
        await handlePaymentFailed(event.data);
        break;
      case 'invoice.paid':
        // Audit only — no business logic in v1
        break;
      default:
        console.log(`[Whop Webhook] Ignoring event type: ${event.type}`);
        break;
    }
  } catch (err) {
    console.error(`[Whop Webhook] ✗ Error processing ${event.type}:`, err);
    // Still record the event to prevent infinite retries
  }

  // Event already recorded in idempotency gate above
  return new Response('OK', { status: 200 });
}
