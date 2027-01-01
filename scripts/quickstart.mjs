#!/usr/bin/env node
/**
 * One-command local setup. Safe to re-run: it never overwrites an existing env
 * file and never deletes data.
 *
 *   pnpm quickstart                      Web app + database + demo data
 *   pnpm quickstart --gemini-key=KEY     Same, and turns on the AI chat
 *   pnpm quickstart --ai                 Same, and prepares the document-reading AI service
 *   pnpm quickstart --no-demo            Skip the demo account
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const AI_DIR = join(ROOT, 'services/ai-v3');
const INFRA_DIR = join(ROOT, 'services/infra');
const WEB_ENV = join(ROOT, 'apps/web/.env.local');
const AI_ENV = join(AI_DIR, '.env');
const INFRA_ENV = join(INFRA_DIR, '.env');
// PaddleOCR has no builds for the newest Python versions. uv downloads this one.
const AI_PYTHON = '3.12';
const IS_WINDOWS = process.platform === 'win32';
// pnpm is a .cmd file on Windows, which can only be started through a shell.
const needsShell = (cmd) => IS_WINDOWS && cmd === 'pnpm';

const projectId = readFileSync(join(ROOT, 'supabase/config.toml'), 'utf8').match(/^project_id = "(.+)"/m)[1];

const args = process.argv.slice(2);
const withAi = args.includes('--ai');
const withDemo = !args.includes('--no-demo');
const geminiKey = args.find((a) => a.startsWith('--gemini-key='))?.slice('--gemini-key='.length);

const step = (msg) => console.log(`\n\x1b[1m==> ${msg}\x1b[0m`);
const fail = (msg) => {
  console.error(`\n\x1b[31m✖ ${msg}\x1b[0m`);
  process.exit(1);
};

/** Run a command and show its output. Stops the setup if it fails. */
function run(cmd, cmdArgs, { cwd = ROOT, hint } = {}) {
  const result = spawnSync(cmd, cmdArgs, { cwd, stdio: 'inherit', shell: needsShell(cmd) });
  if (result.status !== 0) fail(hint ?? `"${cmd} ${cmdArgs.join(' ')}" failed. See the output above.`);
}

/** Run a command and return its output, or null if it fails. */
function read(cmd, cmdArgs, cwd = ROOT) {
  const result = spawnSync(cmd, cmdArgs, { cwd, encoding: 'utf8', shell: needsShell(cmd) });
  return result.status === 0 ? result.stdout : null;
}

const envValue = (file, key) =>
  readFileSync(file, 'utf8').match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1]?.replace(/\s+#.*$/, '').trim();

/** Set KEY=value in an env file, replacing the line if it is already there. */
function setEnv(file, values) {
  let text = readFileSync(file, 'utf8');
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${value}`;
    const pattern = new RegExp(`^(?:# ?)?${key}=.*$`, 'm');
    text = pattern.test(text) ? text.replace(pattern, () => line) : `${text.trimEnd()}\n${line}\n`;
  }
  writeFileSync(file, text);
}

/** Create an env file from its example. Returns false if it already existed. */
function createEnv(file, example) {
  if (existsSync(file)) {
    console.log(`Keeping existing ${file.slice(ROOT.length + 1)}`);
    return false;
  }
  copyFileSync(example, file);
  console.log(`Created ${file.slice(ROOT.length + 1)}`);
  return true;
}

step('Checking Docker');
if (read('docker', ['info']) === null) {
  fail('Docker is not running. Install or start Docker Desktop, then run this again: https://docs.docker.com/get-docker/');
}
if (withAi && read('uv', ['--version']) === null) {
  fail('The AI service needs uv, which installs the right Python for you: https://docs.astral.sh/uv/getting-started/installation/');
}

step('Starting the database (the first run downloads Supabase, which takes a few minutes)');
run('pnpm', ['db:start'], {
  hint: 'Supabase did not start. If a port is already in use, stop your other Supabase project first.',
});
run('pnpm', ['db:migration:up']);

step('Writing env files');
const status = JSON.parse(read('pnpm', ['-s', 'dlx', 'supabase@2', 'status', '-o', 'json']) ?? 'null');
if (!status) fail('Could not read the local Supabase keys. Check it is running with: pnpm db:status');

if (createEnv(WEB_ENV, join(ROOT, 'apps/web/.env.local.example'))) {
  setEnv(WEB_ENV, {
    NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
    SUPABASE_JWT_SECRET: status.JWT_SECRET,
    TWO_FA_COOKIE_SECRET: randomBytes(32).toString('hex'),
    SHARE_ACCESS_SECRET: randomBytes(32).toString('hex'),
    AI_SERVICE_API_KEY: randomBytes(32).toString('hex'),
  });
}
if (geminiKey) {
  setEnv(WEB_ENV, {
    CHAT_BASE_URL: envValue(join(ROOT, 'apps/web/.env.local.example'), '# CHAT_BASE_URL'),
    CHAT_MODEL: envValue(join(ROOT, 'apps/web/.env.local.example'), '# CHAT_MODEL'),
    CHAT_PROVIDER_LABEL: 'gemini',
    CHAT_API_KEY: geminiKey,
  });
  console.log('AI chat is on');
}

if (withDemo) {
  step('Adding the demo account');
  run('pnpm', ['demo']);
}

if (withAi) {
  step('Preparing the AI service');
  createEnv(INFRA_ENV, join(INFRA_DIR, '.env.example'));
  if (createEnv(AI_ENV, join(AI_DIR, '.env.example'))) {
    setEnv(AI_ENV, {
      SUPABASE_URL: status.API_URL,
      SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
      SUPABASE_JWT_SECRET: status.JWT_SECRET,
      AI_SERVICE_API_KEY: envValue(WEB_ENV, 'AI_SERVICE_API_KEY'),
    });
  }
  if (geminiKey) {
    setEnv(INFRA_ENV, { GEMINI_API_KEY: geminiKey });
    setEnv(AI_ENV, { GOOGLE_API_KEY: geminiKey });
  }

  // createdb fails when the database is already there, which is fine on a re-run.
  for (const db of ['litellm', 'prefect']) {
    read('docker', ['exec', `supabase_db_${projectId}`, 'createdb', '-U', 'postgres', db]);
  }

  // --no-deps leaves out Ollama and the speech model, which need an NVIDIA GPU.
  run('docker', ['compose', 'up', '-d', '--no-deps', 'redis', 'litellm', 'prefect'], { cwd: INFRA_DIR });

  if (!existsSync(join(AI_DIR, '.venv'))) run('uv', ['venv', '--python', AI_PYTHON, '.venv'], { cwd: AI_DIR });
  run('uv', ['pip', 'install', '-e', '.', 'paddlepaddle'], { cwd: AI_DIR });
}

const appUrl = envValue(WEB_ENV, 'NEXT_PUBLIC_APP_URL');
step('Ready');
console.log(`Start the app:   pnpm dev
Open:            ${appUrl}`);
if (withDemo) {
  console.log(`Demo login:      ${envValue(WEB_ENV, 'DEMO_USER_EMAIL')} / ${envValue(WEB_ENV, 'DEMO_USER_PASSWORD')}`);
}
console.log(`Sign-up emails:  ${status.MAILPIT_URL ?? status.INBUCKET_URL} (nothing is really sent)`);
if (withAi) {
  const py = IS_WINDOWS ? '.venv\\Scripts\\python' : '.venv/bin/python';
  console.log(`
AI service, in two more terminals from services/ai-v3:
  ${py} -m uvicorn app.main:app --port ${new URL(envValue(WEB_ENV, 'AI_SERVICE_URL')).port}
  ${py} -m app.worker`);
}
