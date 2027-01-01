import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { DEMO_EMAIL, demoFetch } from '../backend';

// The real client, so that these tests break if it starts sending requests the demo can't answer.
const createDemoClient = () =>
  createClient('http://demo.test/demo-api', 'demo', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: demoFetch },
  });

describe('demo backend', () => {
  const db = createDemoClient();

  it('filters, sorts and limits', async () => {
    const { data } = await db
      .from('lab_results')
      .select('test_name, value, test_date')
      .eq('test_name', 'Hemoglobin A1c')
      .gt('value', 5.5)
      .order('test_date', { ascending: false })
      .limit(2);
    expect(data!.map((row) => row.value)).toEqual([5.8, 6.1]);
  });

  it('matches text in any of several columns', async () => {
    const { data } = await db.from('documents').select('title').or('title.ilike.%annual%,doctor_name.ilike.%lina%');
    expect(data).toHaveLength(3);
  });

  it('puts empty values last when asked to', async () => {
    const { data } = await db.from('medications').select('end_date').order('end_date', { ascending: false, nullsFirst: false });
    expect(data![0]!.end_date).not.toBeNull();
    expect(data!.at(-1)!.end_date).toBeNull();
  });

  it('follows relations in both directions', async () => {
    const { data: share } = await db
      .from('shares')
      .select('short_code, case_study:case_studies!inner(title, profile:profiles(first_name))')
      .eq('short_code', 'layla-demo')
      .single();
    expect(share).toMatchObject({ case_study: { title: 'Blood sugar follow-up', profile: { first_name: 'Layla' } } });

    const { data: chats } = await db.from('conversations').select('title, chat_messages(count)');
    expect(chats![0]!.chat_messages).toEqual([{ count: 2 }]);
  });

  it('counts without returning rows', async () => {
    const { count, data } = await db.from('documents').select('*', { count: 'exact', head: true });
    expect({ count, data }).toEqual({ count: 4, data: null });
  });

  it('reports a missing single row like Supabase does', async () => {
    const { error } = await db.from('documents').select('*').eq('id', 'nope').single();
    expect(error?.code).toBe('PGRST116');
  });

  it('refuses every change', async () => {
    const results = await Promise.all([
      db.from('profiles').update({ last_name: 'Changed' }).eq('first_name', 'Layla'),
      db.from('medications').insert({ name: 'Spam' }),
      db.from('documents').delete().neq('id', 'x'),
      db.rpc('admin_upgrade_subscription_tier', {}),
      db.storage.from('documents').upload('x.pdf', 'x'),
      db.storage.from('documents').remove(['x.pdf']),
      db.auth.signUp({ email: 'new@halaty.org', password: 'Abcdefgh123!' }),
    ]);
    for (const { error } of results) expect(error?.message).toBe('This demo is read-only');
    const { data } = await db.from('profiles').select('last_name').eq('first_name', 'Layla').single();
    expect(data!.last_name).toBe('Hassan');
  });

  it('signs in to the sample account only', async () => {
    const client = createDemoClient();
    expect((await client.auth.signInWithPassword({ email: 'someone@halaty.org', password: 'x' })).data.user).toBeNull();
    expect((await client.auth.getUser()).data.user).toBeNull();
    expect((await client.auth.signInWithPassword({ email: DEMO_EMAIL, password: 'demo' })).error).toBeNull();
    expect((await client.auth.getUser()).data.user?.email).toBe(DEMO_EMAIL);
  });

  it('opens the sample documents', async () => {
    const { data: document } = await db.from('documents').select('file_path').limit(1).single();
    const { data } = await db.storage.from('documents').createSignedUrl(document!.file_path, 60);
    const response = await demoFetch(data!.signedUrl);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect((await response.text()).startsWith('%PDF')).toBe(true);
  });
});
