#!/usr/bin/env node
/**
 * Fills an empty Supabase project with the public demo, then locks it so that
 * nobody can change anything. Settings come from .env.demo. See docs/DEMO.md.
 *
 *   pnpm demo:cloud
 *
 * Safe to run again after an update. It refuses a database that has any user
 * other than the demo account.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENV_FILE = join(ROOT, '.env.demo');

const step = (msg) => console.log(`\n\x1b[1m==> ${msg}\x1b[0m`);
const fail = (msg) => {
  console.error(`\n\x1b[31m✖ ${msg}\x1b[0m`);
  process.exit(1);
};

if (!existsSync(ENV_FILE)) fail('Copy .env.demo.example to .env.demo and fill it in first. See docs/DEMO.md.');
process.loadEnvFile(ENV_FILE);

const required = ['DEMO_DATABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'NEXT_PUBLIC_APP_URL', 'DEMO_USER_EMAIL', 'DEMO_USER_PASSWORD'];
const empty = required.filter((key) => !process.env[key]);
if (empty.length) fail(`Fill these in .env.demo: ${empty.join(', ')}`);

const { DEMO_DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DEMO_USER_EMAIL } = process.env;

const database = new URL(DEMO_DATABASE_URL);

/** Run SQL as the database owner. The password goes in the environment, so it isn't in the process list. */
function psql(args) {
  const result = spawnSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    env: {
      ...process.env,
      PGHOST: database.hostname,
      PGPORT: database.port || '5432',
      PGUSER: decodeURIComponent(database.username),
      PGPASSWORD: decodeURIComponent(database.password),
      PGDATABASE: database.pathname.slice(1) || 'postgres',
      PGOPTIONS: '-c client_min_messages=warning',
    },
  });
  if (result.error?.code === 'ENOENT') fail('psql is needed. Ubuntu: sudo apt install postgresql-client. Mac: brew install libpq');
  if (result.status !== 0) fail(`The database refused: ${result.stderr.trim()}`);
  return result.stdout.trim();
}

function run(cmd, args, env = {}) {
  const result = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });
  if (result.status !== 0) fail('That step failed. See the output above.');
}

step('Checking that this is a demo database');
const others = psql(['-tA', '-v', `demo=${DEMO_USER_EMAIL}`, '-f', join(ROOT, 'supabase/demo/count-other-users.sql')]);
if (others !== '0') {
  fail(`This database has ${others} user(s) besides the demo account. Stopping, so that real data isn't locked or made public. Use a new, empty project.`);
}

step('Creating the tables');
psql(['-c', 'DROP SCHEMA IF EXISTS demo CASCADE']); // unlock, if this is a second run
run('pnpm', ['dlx', 'supabase@2', 'db', 'push', '--yes', '--db-url', DEMO_DATABASE_URL]);

step('Adding the sample data');
run('node', [join(ROOT, 'packages/supabase/scripts/seed-demo.mjs')], { DEMO_ALLOW_REMOTE: 'true' });

step('Locking the database');
psql(['-f', join(ROOT, 'supabase/demo/read-only.sql')]);

const headers = {
  apikey: SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
  'Content-Type': 'application/json',
};
const api = `${NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, '')}/rest/v1`;
const read = await fetch(`${api}/profiles?select=id&limit=1`, { headers });
const write = await fetch(`${api}/profiles?first_name=eq.Layla`, { method: 'PATCH', headers, body: JSON.stringify({ last_name: 'Changed' }) });
if (!read.ok) fail(`The demo data can't be read (HTTP ${read.status}).`);
if (write.ok) fail('The lock is not working: a test change went through. Do not publish this demo.');

step('Ready');
console.log(`The data can be read, and a test change was refused.

Now set these where the website is hosted, then deploy:
  NEXT_PUBLIC_SUPABASE_URL, SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
  TWO_FA_COOKIE_SECRET, SHARE_ACCESS_SECRET
  DEMO_MODE=true
  DEMO_USER_EMAIL, DEMO_USER_PASSWORD   (the same as in .env.demo)
  REGISTRATION_OPEN=false

Your demo link: ${process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')}/demo`);
