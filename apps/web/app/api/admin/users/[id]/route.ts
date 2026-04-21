import { requireAdmin } from '@/lib/queries/admin';
import { createAdminClient } from '@workspace/supabase/server';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if (guard) return guard;

  const { id } = await params;
  const admin = await createAdminClient();

  const [
    { data: user },
    { data: subscription },
    { data: credits },
    { data: transactions },
    { data: profiles },
    { count: docCount },
  ] = await Promise.all([
    admin.from('users').select('*').eq('id', id).single(),
    admin.from('subscriptions').select('*').eq('user_id', id).single(),
    admin.from('ai_credits').select('*').eq('user_id', id).order('period_start', { ascending: false }).limit(1).single(),
    admin.from('ai_credit_transactions').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(50),
    admin.from('profiles').select('id, first_name, last_name, created_at').eq('user_id', id),
    admin.from('documents').select('*', { count: 'exact', head: true }).in('profile_id',
      (await admin.from('profiles').select('id').eq('user_id', id)).data?.map(p => p.id) || []
    ),
  ]);

  if (!user) {
    return Response.json({ error: 'User not found' }, { status: 404 });
  }

  return Response.json({ user, subscription, credits, transactions, profiles, docCount: docCount || 0 });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if (guard) return guard;

  const { id } = await params;
  const body = await req.json();
  const admin = await createAdminClient();

  const results: Record<string, unknown> = {};

  // Update subscription fields (allowlisted only)
  if (body.subscription) {
    const allowedSubFields = ['tier', 'status'] as const;
    const safeSub: Record<string, unknown> = {};
    for (const key of allowedSubFields) {
      if (key in body.subscription) safeSub[key] = body.subscription[key];
    }
    if (Object.keys(safeSub).length > 0) {
      const { error } = await admin
        .from('subscriptions')
        .update(safeSub)
        .eq('user_id', id);
      results.subscription = error ? { error: 'Update failed' } : { ok: true };
    }
  }

  // Update credits (allowlisted only)
  if (body.credits) {
    const allowedCreditFields = ['credits_remaining', 'credits_monthly_allocation'] as const;
    const safeCreds: Record<string, unknown> = {};
    for (const key of allowedCreditFields) {
      if (key in body.credits) safeCreds[key] = body.credits[key];
    }
    if (Object.keys(safeCreds).length > 0) {
      const { error } = await admin
        .from('ai_credits')
        .update(safeCreds)
        .eq('user_id', id);
      results.credits = error ? { error: 'Update failed' } : { ok: true };
    }
  }

  // If tier changed, also update limits from get_tier_limits()
  if (body.subscription?.tier) {
    const { data: limits } = await admin.rpc('get_tier_limits', { tier_name: body.subscription.tier });
    if (limits && limits[0]) {
      const tierLimits = limits[0];
      await admin.from('subscriptions').update({
        max_documents: tierLimits.max_documents,
        max_storage_bytes: tierLimits.max_storage_bytes,
        max_dicom_studies: tierLimits.max_dicom_studies,
        max_ocr_pages_monthly: tierLimits.max_ocr_pages_monthly,
        max_voice_note_duration_seconds: tierLimits.max_voice_note_duration_seconds,
        max_case_study_records: tierLimits.max_case_study_records,
        max_voice_notes: tierLimits.max_voice_notes,
        max_medications: tierLimits.max_medications,
        max_profiles: tierLimits.max_profiles,
        max_case_studies: tierLimits.max_case_studies,
        max_shares: tierLimits.max_shares,
      }).eq('user_id', id);

      // Update AI credits allocation
      await admin.from('ai_credits').update({
        credits_monthly_allocation: tierLimits.ai_credits_monthly,
        credits_remaining: tierLimits.ai_credits_monthly,
      }).eq('user_id', id);

      results.limitsUpdated = true;
    }
  }

  return Response.json(results);
}
