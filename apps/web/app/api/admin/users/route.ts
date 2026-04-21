import { requireAdmin } from '@/lib/queries/admin';
import { createAdminClient } from '@workspace/supabase/server';

export async function GET(req: Request) {
  const guard = await requireAdmin();
  if (guard) return guard;

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page') || '1', 10);
  const limit = Math.min(parseInt(searchParams.get('limit') || '50', 10), 100);
  const search = searchParams.get('search') || '';
  const offset = (page - 1) * limit;

  const admin = await createAdminClient();

  // Get users with their subscriptions and credits
  let query = admin
    .from('users')
    .select(`
      id,
      email,
      external_auth_id,
      created_at,
      subscriptions (
        id, tier, status, max_documents, max_storage_bytes,
        current_period_start, current_period_end, downgraded_at
      ),
      ai_credits (
        credits_remaining, credits_monthly_allocation,
        period_start, period_end
      ),
      profiles (
        id, first_name, last_name
      )
    `, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (search) {
    query = query.ilike('email', `%${search}%`);
  }

  const { data, count, error } = await query;

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({
    users: data || [],
    total: count || 0,
    page,
    limit,
  });
}
