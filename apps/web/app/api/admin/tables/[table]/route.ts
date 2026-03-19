import { requireAdmin } from '@/lib/queries/admin';
import { createAdminClient } from '@workspace/supabase/server';

// Only operational/billing tables — NO health data tables (lab_results, medications,
// vital_signs, diagnoses, voice_notes, chat_messages, documents content).
// Admin should see aggregate stats, not individual health records.
const ALLOWED_TABLES = [
  'users', 'profiles', 'subscriptions', 'ai_credits', 'ai_credit_transactions',
  'processing_jobs', 'billing_webhook_events', 'audit_logs',
  'notifications', 'shares',
] as const;

type AllowedTable = typeof ALLOWED_TABLES[number];

// Columns allowed for ordering and searching per table (prevents injection via column names)
const SAFE_COLUMNS: Record<string, readonly string[]> = {
  users: ['id', 'created_at', 'updated_at', 'email', 'display_name'],
  profiles: ['id', 'created_at', 'updated_at', 'first_name', 'last_name'],
  subscriptions: ['id', 'created_at', 'updated_at', 'tier', 'status'],
  ai_credits: ['id', 'created_at', 'updated_at', 'user_id'],
  ai_credit_transactions: ['id', 'created_at', 'operation', 'credits'],
  processing_jobs: ['id', 'created_at', 'updated_at', 'status', 'document_id'],
  billing_webhook_events: ['id', 'created_at', 'event_type'],
  audit_logs: ['id', 'created_at', 'action', 'table_name'],
  notifications: ['id', 'created_at', 'type', 'is_read'],
  shares: ['id', 'created_at', 'updated_at', 'status', 'share_type'],
};

// Columns that must NEVER be updated via the admin table editor
const BLOCKED_UPDATE_COLUMNS = new Set([
  'id', 'created_at', 'external_auth_id', 'password_hash',
  'share_token', 'billing_provider_id', 'billing_customer_id',
]);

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
  const requestedOrder = searchParams.get('order') || 'created_at';
  const search = searchParams.get('search') || '';
  const searchCol = searchParams.get('searchCol') || '';

  // Validate column names against allowlist to prevent injection
  const safeColumns = SAFE_COLUMNS[table] ?? ['id', 'created_at'];
  const orderBy = safeColumns.includes(requestedOrder) ? requestedOrder : 'created_at';

  const admin = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (admin as any)
    .from(table)
    .select('*', { count: 'exact' })
    .order(orderBy, { ascending: false })
    .range(offset, offset + limit - 1);

  if (search && searchCol && safeColumns.includes(searchCol)) {
    query = query.ilike(searchCol, `%${search}%`);
  }

  const { data, count, error } = await query;

  if (error) {
    return Response.json({ error: 'Query failed' }, { status: 500 });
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

  // Strip blocked columns from updates to prevent modifying sensitive fields
  const safeUpdates: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(updates)) {
    if (!BLOCKED_UPDATE_COLUMNS.has(key)) {
      safeUpdates[key] = value;
    }
  }

  if (Object.keys(safeUpdates).length === 0) {
    return Response.json({ error: 'No valid fields to update' }, { status: 400 });
  }

  const admin = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (admin as any)
    .from(table)
    .update(safeUpdates)
    .eq('id', id);

  if (error) {
    return Response.json({ error: 'Update failed' }, { status: 500 });
  }

  return Response.json({ ok: true });
}
