/**
 * Saves the demo account from your local Supabase into the website, for the
 * public demo that runs without a database (DEMO_MODE=true).
 *
 *   pnpm demo && pnpm demo:build
 *
 * Only copies the demo account's made-up data, and only from a local Supabase.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const here = dirname(fileURLToPath(import.meta.url));
process.loadEnvFile(join(here, '../../../apps/web/.env.local'));
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, DEMO_USER_EMAIL: email } = process.env;

if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
  throw new Error(`Refusing to copy data from ${url}: it is not a local Supabase`);
}

const db = createClient(url, key, { auth: { persistSession: false } });

async function ok(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

const user = await ok(db.from('users').select('*').eq('email', email).single());
const profileIds = (await ok(db.from('profiles').select('id').eq('user_id', user.id))).map((p) => p.id);
const caseIds = (await ok(db.from('case_studies').select('id').in('profile_id', profileIds))).map((c) => c.id);
const chatIds = (await ok(db.from('conversations').select('id').eq('user_id', user.id))).map((c) => c.id);

// Which rows belong to the demo account. Every other table is left empty.
const OWNED_BY = {
  profiles: ['user_id', [user.id]],
  subscriptions: ['user_id', [user.id]],
  ai_credits: ['user_id', [user.id]],
  storage_usage: ['user_id', [user.id]],
  notifications: ['user_id', [user.id]],
  documents: ['profile_id', profileIds],
  imaging_studies: ['profile_id', profileIds],
  lab_results: ['profile_id', profileIds],
  vital_signs: ['profile_id', profileIds],
  diagnoses: ['profile_id', profileIds],
  medications: ['profile_id', profileIds],
  voice_notes: ['profile_id', profileIds],
  case_studies: ['id', caseIds],
  case_study_items: ['case_study_id', caseIds],
  shares: ['case_study_id', caseIds],
  conversations: ['id', chatIds],
  chat_messages: ['conversation_id', chatIds],
};

const tables = { users: [user] };
for (const [table, [column, ids]] of Object.entries(OWNED_BY)) {
  tables[table] = ids.length ? await ok(db.from(table).select('*').in(column, ids)) : [];
}

const files = {};
for (const { file_path } of tables.documents) {
  const blob = await ok(db.storage.from('documents').download(file_path));
  files[`documents/${file_path}`] = { type: blob.type, base64: Buffer.from(await blob.arrayBuffer()).toString('base64') };
}

const { data: auth } = await db.auth.admin.getUserById(user.external_auth_id);
const { id, aud, role, email_confirmed_at, app_metadata, user_metadata, created_at } = auth.user;
const authUser = { id, aud, role, email, email_confirmed_at, app_metadata, user_metadata, identities: [], created_at };

const out = join(here, '../src/demo/data.json');
writeFileSync(out, `${JSON.stringify({ authUser, tables, files }, null, 1)}\n`);
console.log(`Saved ${Object.values(tables).flat().length} rows and ${Object.keys(files).length} files to ${out}`);
