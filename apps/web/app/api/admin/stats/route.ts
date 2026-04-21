import { requireAdmin } from '@/lib/queries/admin';
import { createAdminClient } from '@workspace/supabase/server';

export async function GET() {
  const guard = await requireAdmin();
  if (guard) return guard;

  const admin = await createAdminClient();

  const [
    { count: totalUsers },
    { data: allSubs },
    { data: creditUsage },
    { count: docsToday },
    { count: docsWeek },
    { count: docsTotal },
    { data: voiceSessions },
    { count: activeJobs },
  ] = await Promise.all([
    admin.from('users').select('*', { count: 'exact', head: true }),
    admin.from('subscriptions').select('tier'),
    admin.from('ai_credit_transactions')
      .select('credits_used')
      .gte('created_at', new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()),
    admin.from('documents')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', new Date(Date.now() - 86400000).toISOString()),
    admin.from('documents')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', new Date(Date.now() - 7 * 86400000).toISOString()),
    admin.from('documents').select('*', { count: 'exact', head: true }),
    admin.from('ai_credit_transactions')
      .select('credits_used')
      .eq('operation', 'voice_chat')
      .gte('created_at', new Date(Date.now() - 86400000).toISOString()),
    admin.from('processing_jobs')
      .select('*', { count: 'exact', head: true })
      .in('status', ['pending', 'processing']),
  ]);

  const tiers = {
    free: allSubs?.filter(s => s.tier === 'free').length || 0,
    basic: allSubs?.filter(s => s.tier === 'basic').length || 0,
    family: allSubs?.filter(s => s.tier === 'family').length || 0,
  };

  const totalCreditsUsed = creditUsage?.reduce((sum, t) => sum + (t.credits_used || 0), 0) || 0;
  const totalVoiceMinutes = voiceSessions?.reduce((sum, t) => sum + (t.credits_used || 0), 0) || 0;

  return Response.json({
    users: { total: totalUsers || 0, tiers },
    credits: { usedThisMonth: totalCreditsUsed },
    documents: { today: docsToday || 0, week: docsWeek || 0, total: docsTotal || 0 },
    voice: { sessionsToday: totalVoiceMinutes },
    jobs: { active: activeJobs || 0 },
  });
}
