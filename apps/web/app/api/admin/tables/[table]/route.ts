import { requireAdmin } from '@/lib/queries/admin';
import { createAdminClient } from '@workspace/supabase/server';

const ALLOWED_TABLES = [
  'users', 'profiles', 'subscriptions', 'ai_credits', 'ai_credit_transactions',
  'documents', 'processing_jobs', 'billing_webhook_events', 'audit_logs',
  'lab_results', 'medications', 'vital_signs', 'diagnoses', 'voice_notes',
  'imaging_studies', 'case_studies', 'shares', 'conversations', 'notifications',
] as const;

type AllowedTable = typeof ALLOWED_TABLES[number];

export async function GET(req: Request, { params }: { params: Promise<{ table: string }> }) {
  const guard = await requireAdmin();
  if (guard) return guard;

  const { table } = await params;
  if (!ALLOWED_TABLES.includes(table as AllowedTable)) {
    return Response.json({ error: `Table '${table}' not allowed` }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get('page') || '1', 10);
  const limit = Math.min(parseInt(searchParams.get('limit') || '25', 10), 100);
  const offset = (page - 1) * limit;
  const orderBy = searchParams.get('order') || 'created_at';
  const search = searchParams.get('search') || '';
  const searchCol = searchParams.get('searchCol') || '';

  const admin = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (admin as any)
    .from(table)
    .select('*', { count: 'exact' })
    .order(orderBy, { ascending: false })
    .range(offset, offset + limit - 1);

  if (search && searchCol) {
    query = query.ilike(searchCol, `%${search}%`);
  }

  const { data, count, error } = await query;

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({
    rows: data || [],
    total: count || 0,
    page,
    limit,
    table,
    allowedTables: ALLOWED_TABLES,
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ table: string }> }) {
  const guard = await requireAdmin();
  if (guard) return guard;

  const { table } = await params;
  if (!ALLOWED_TABLES.includes(table as AllowedTable)) {
    return Response.json({ error: `Table '${table}' not allowed` }, { status: 400 });
  }

  const body = await req.json();
  const { id, updates } = body;

  if (!id || !updates || typeof updates !== 'object') {
    return Response.json({ error: 'id and updates required' }, { status: 400 });
  }

  const admin = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (admin as any)
    .from(table)
    .update(updates)
    .eq('id', id);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ ok: true });
}
