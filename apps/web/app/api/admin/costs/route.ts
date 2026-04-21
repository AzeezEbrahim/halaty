import { requireAdmin } from '@/lib/queries/admin';
import { createAdminClient } from '@workspace/supabase/server';

export async function GET() {
  const guard = await requireAdmin();
  if (guard) return guard;

  const admin = await createAdminClient();
  const litellmUrl = process.env.LITELLM_URL;
  if (!litellmUrl) return Response.json({ error: 'Server configuration error' }, { status: 500 });
  const litellmKey = process.env.LITELLM_API_KEY;
  if (!litellmKey) return Response.json({ error: 'Server configuration error' }, { status: 500 });

  // Fetch LiteLLM spend logs
  let spendLogs: unknown[] = [];
  try {
    const res = await fetch(`${litellmUrl}/spend/logs?limit=500`, {
      headers: { Authorization: `Bearer ${litellmKey}` },
    });
    if (res.ok) {
      spendLogs = await res.json();
    }
  } catch { /* LiteLLM unavailable */ }

  // Credit transactions this month
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const { data: transactions } = await admin
    .from('ai_credit_transactions')
    .select('user_id, credits_used, operation, created_at')
    .gte('created_at', monthStart)
    .order('created_at', { ascending: false });

  // Aggregate by operation
  const byOperation: Record<string, number> = {};
  const byUser: Record<string, number> = {};
  for (const t of transactions || []) {
    byOperation[t.operation] = (byOperation[t.operation] || 0) + t.credits_used;
    byUser[t.user_id] = (byUser[t.user_id] || 0) + t.credits_used;
  }

  // Top spenders
  const topSpenders = Object.entries(byUser)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([userId, credits]) => ({ userId, credits }));

  // Enrich top spenders with email
  if (topSpenders.length > 0) {
    const { data: users } = await admin
      .from('users')
      .select('id, email')
      .in('id', topSpenders.map(s => s.userId));
    const emailMap = new Map(users?.map(u => [u.id, u.email]) || []);
    for (const s of topSpenders) {
      (s as any).email = emailMap.get(s.userId) || 'unknown';
    }
  }

  return Response.json({
    spendLogs: Array.isArray(spendLogs) ? spendLogs.slice(0, 100) : [],
    transactions: {
      total: transactions?.length || 0,
      byOperation,
      topSpenders,
    },
  });
}
