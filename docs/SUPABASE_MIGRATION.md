# Supabase Project Migration Runbook

Step-by-step playbook for migrating Halaty's Supabase project from one region to another (e.g., Tokyo → Frankfurt). Use this when the page-load latency or upload speed is dominated by Supabase being in a far-away region from your Hetzner box.

> **TL;DR**: Create new Supabase project in target region → apply schema → migrate data → swap env vars in 4 places (`.env.production`, Coolify, GitHub Secrets, Google OAuth) → push a build to bake the new `NEXT_PUBLIC_*` values into the web image → verify → keep old project alive 7 days as backup → delete.
>
> **Total time**: 1.5–3 hours active work + ~10 min build/deploy time. Plan to be hands-on the whole time.
>
> **Downtime expectation**: ~15-30 min if you do everything cleanly, plus the few minutes between cutover and verification. Schedule for a low-traffic window.

---

## Why migrate

Symptoms that Supabase region is your bottleneck:

- Page loads on halaty.org take 3-30 seconds even though the server is healthy
- Uploads (especially X-rays / DICOM) crawl
- `docker stats` on Hetzner shows web container low CPU but high I/O wait
- A direct test from inside the web container `wget http://localhost:3000/` takes >2s

If your Hetzner box is in **Falkenstein, DE** (`eu-central`) and your Supabase project is in **Tokyo, JP** (`ap-northeast-1`):
- Every server-side render: middleware → `auth.getUser()` → Tokyo → ~250 ms RTT
- A page with 4 sequential queries: ~1000 ms of pure network latency
- Same in Frankfurt: ~5 ms RTT, page renders ~50 ms

This 250 ms multiplier is the root cause. Migrating fixes it.

---

## Pre-flight checklist (do these BEFORE starting)

- [ ] Pick the target region (match your Hetzner region — for Falkenstein use **Frankfurt `eu-central-1`**)
- [ ] You have access to: Supabase Cloud, Coolify UI, Google Cloud Console, GitHub repo settings, your laptop with `git`, `psql`, `curl`
- [ ] Your `.env.production` on your laptop is up to date (we'll edit it)
- [ ] You have your **OLD** Supabase project's:
  - Direct DB connection string (for `pg_dump`) — Settings → Database → Connection string → **Direct** tab
  - DB password (Settings → Database → Reset password if you don't remember)
- [ ] You have **gh CLI** authenticated (`gh auth status` prints "Logged in")
- [ ] Storage objects: count them now in old project (Storage → buckets → row count). If <50 files you can copy by hand later. If hundreds, plan for `rclone`.
- [ ] Tell anyone using halaty.org you'll have ~30 min downtime
- [ ] Read this entire doc once before starting

---

## Phase 0 — Inventory: where the OLD project's values live

Before we start, know all the places we'll need to update later. Verify each is what you expect.

### 0.1 Local laptop: `.env.production`

```bash
cd ~/projects/halaty-ai/halaty-saas
grep -nE "^(NEXT_PUBLIC_SUPABASE_|SUPABASE_|DATABASE_URL)" .env.production
```

Should print ~9 lines. If any are missing, check `.env.production.example` for the full list.

### 0.2 Coolify env panel

Open your Coolify app → **Environment Variables** tab. The same ~9 keys should be set per-service (web, ai-v3-api, ai-v3-worker, ai-v3-voice-agent, litellm, prefect — the latter two reference `SUPABASE_DB_*` for the litellm/prefect databases).

Take a **screenshot** of the env panel before you change anything.

### 0.3 GitHub Secrets (build-time only)

```bash
gh secret list --repo AzeezEbrahim/halaty | grep -E "SUPABASE|NEXT_PUBLIC"
```

Should show:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

These get baked into the web Docker image at build time. The service-role key + JWT secret are runtime-only (Coolify env), not in GH Secrets.

### 0.4 Google Cloud Console

Open https://console.cloud.google.com → APIs & Services → Credentials → click your OAuth 2.0 Client. **Authorized redirect URIs** should include something like:
```
https://OLD-REF.supabase.co/auth/v1/callback
```
We'll add the new one and remove this later.

---

## Phase 1 — Create the new Supabase project (15 min)

### 1.1 Create the project

1. Go to https://supabase.com/dashboard
2. Click **"New project"**
3. Choose:
   - **Name**: `halaty-prod` (or whatever)
   - **Region**: **Frankfurt (`eu-central-1`)** ← match your Hetzner region
   - **Database password**: generate a strong one and **save it in your password manager NOW**
   - **Plan**: **Pro** (you need it for daily backups + custom domain later)
4. Click **"Create project"**
5. Wait ~2 min for provisioning

### 1.2 Capture the new project's values

Open your new project's settings and copy these into a temporary note (we'll paste them into env files in Phase 4):

| Where in dashboard | Variable name in our code |
|---|---|
| Project Settings → API → Project URL | `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_URL` |
| Project Settings → API → Project API keys → `anon` `public` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| Project Settings → API → Project API keys → `service_role` `secret` | `SUPABASE_SERVICE_ROLE_KEY` |
| Project Settings → API → JWT Settings → JWT Secret | `SUPABASE_JWT_SECRET` |
| Project Settings → Database → Connection string → **Session pooler** tab → host | `SUPABASE_DB_HOST` (e.g. `aws-0-eu-central-1.pooler.supabase.com`) |
| Same → port | `SUPABASE_DB_PORT` (5432 for session pooler) |
| Same → user | `SUPABASE_DB_USER` (e.g. `postgres.NEW-REF`) |
| The DB password you set in 1.1 | `SUPABASE_DB_PASSWORD` |

**Important**: use the **Session pooler** (port 5432), not Direct (IPv6-only, breaks Docker) and not Transaction pooler (port 6543, breaks prepared statements).

### 1.3 Verify connection works

From your laptop:

```bash
PGPASSWORD='YOUR_NEW_DB_PASSWORD' psql \
  -h aws-0-eu-central-1.pooler.supabase.com \
  -p 5432 \
  -U postgres.NEW-REF \
  -d postgres \
  -c "SELECT current_database(), version();"
```

Expected: prints `postgres` and the Postgres version. If it errors → fix the connection string before continuing.

---

## Phase 2 — Apply schema in the new project (10 min)

### 2.1 Build migration files (deterministic from your `schemas/`)

```bash
cd ~/projects/halaty-ai/halaty-saas
pnpm db:build
```

This generates fresh migration SQL into `supabase/migrations/` from your `schemas/core/` and `schemas/supabase/`.

### 2.2 Apply via Supabase CLI

```bash
# Link the CLI to the NEW project
supabase link --project-ref NEW-REF

# Push migrations
supabase db push
```

Expected: prints "Applied migrations" for each `.sql` file. Takes ~30 sec.

If `supabase link` asks for the DB password, paste the one from step 1.1.

### 2.3 Create the extra databases for LiteLLM + Prefect

Supabase Cloud Dashboard → SQL Editor → paste:

```sql
CREATE DATABASE litellm;
CREATE DATABASE prefect;
```

Run. Should print `CREATE DATABASE` twice. Verify:

```sql
SELECT datname FROM pg_database WHERE datname IN ('litellm', 'prefect', 'postgres');
```

Should return 3 rows.

### 2.4 Verify schema is correct

In SQL Editor:

```sql
-- should return ~30 tables (users, profiles, documents, etc.)
SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';

-- should return your auth tables
SELECT count(*) FROM information_schema.tables WHERE table_schema = 'auth';

-- should return your storage buckets
SELECT id FROM storage.buckets;
```

If any look wrong: `pnpm db:build` again, check `supabase/schemas/`, then `supabase db push --include-all` to force re-apply.

---

## Phase 3 — Configure Auth in the new project (15 min)

### 3.1 Auth → URL Configuration

Dashboard → Authentication → URL Configuration:
- **Site URL**: `https://halaty.org`
- **Redirect URLs**: add (one per line)
  ```
  https://halaty.org/**
  http://localhost:3000/**
  ```

Save.

### 3.2 Auth → Providers → Google

Dashboard → Authentication → Providers → Google:
1. Toggle **Enable Sign in with Google** ON
2. Paste **Client ID** + **Client Secret** from your existing Google Cloud OAuth client (same one as before — we don't create a new OAuth client, we add a new redirect URI to it in Phase 5)
3. Save

### 3.3 Auth → SMTP (Resend)

Dashboard → Authentication → SMTP Settings:
- **Sender email**: `noreply@halaty.org`
- **Sender name**: `Halaty`
- **SMTP host**: `smtp.resend.com`
- **SMTP port**: `465`
- **SMTP username**: `resend`
- **SMTP password**: your `RESEND_API_KEY` (the `re_xxx...` value from `.env.production`)

Toggle **Enable Custom SMTP** ON. Save. Click **"Send test email"** to verify.

### 3.4 Auth → Email Templates

Dashboard → Authentication → Email Templates. There are 5 templates: Confirm signup, Invite user, Magic Link, Change Email Address, Reset Password.

For each one, copy the HTML from your **OLD** project's same dashboard tab and paste into the new project. Save.

(If you customized them. If you never customized, defaults are fine — skip.)

### 3.5 Custom domain (optional, do later)

If you want OAuth consent screen to say `auth.halaty.org` instead of `NEW-REF.supabase.co`, follow https://supabase.com/docs/guides/platform/custom-domains. **Skip for migration; do it later.**

---

## Phase 4 — Migrate data (20-40 min depending on size)

### 4.1 Dump from OLD project

```bash
mkdir -p /tmp/halaty-migration
cd /tmp/halaty-migration

# Replace OLD-REF + OLD-PWD with your old project values
pg_dump --schema=public --schema=auth --schema=storage \
        --no-owner --no-privileges --data-only \
        --exclude-table=auth.audit_log_entries \
        --exclude-table=auth.schema_migrations \
        --exclude-table=storage.migrations \
        "postgresql://postgres.OLD-REF:OLD-PWD@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres" \
        > halaty_data.sql

ls -lh halaty_data.sql   # sanity-check: should be a non-empty file
```

If `pg_dump` errors on permissions for some auth tables, that's normal — Supabase locks down some tables. Add more `--exclude-table=` flags as needed.

### 4.2 Restore into NEW project

```bash
# Replace NEW-REF + NEW-PWD with your new project values
psql "postgresql://postgres.NEW-REF:NEW-PWD@aws-0-eu-central-1.pooler.supabase.com:5432/postgres" \
     -v ON_ERROR_STOP=0 \
     < halaty_data.sql 2>&1 | tee restore.log
```

Watch the output. Many lines will be `INSERT 0 1` etc. Some FK violations or duplicate-key warnings are expected and OK on first pass.

### 4.3 Verify row counts match

In each project's SQL Editor, run:

```sql
SELECT
  (SELECT count(*) FROM auth.users)         AS auth_users,
  (SELECT count(*) FROM public.users)       AS public_users,
  (SELECT count(*) FROM public.profiles)    AS profiles,
  (SELECT count(*) FROM public.documents)   AS documents,
  (SELECT count(*) FROM public.medications) AS medications,
  (SELECT count(*) FROM public.subscriptions) AS subscriptions;
```

Compare both. Numbers should match. If not, re-run `psql ... < halaty_data.sql` and check `restore.log` for errors.

### 4.4 Migrate Storage objects

Storage objects (uploaded X-rays, avatars, etc.) need to be physically copied from the old bucket to the new bucket. Two paths:

**Path A — manual (if you have <50 files, or for the very first cutover with no real users yet):**

For each bucket (`documents`, `imaging`, `avatars`, `medications`, `voice-notes`, `case-study-exports`, `shared-exports`):
1. OLD project → Storage → bucket → click each file → Download
2. NEW project → Storage → bucket → Upload
3. Verify by counting files in both

**Path B — `rclone sync` (for many files):**

Get S3 credentials from each project's Storage → Settings → S3 connection. Then:

```bash
# Configure rclone for both endpoints (one-time)
rclone config   # add two remotes: halaty_old and halaty_new, each as type=s3 with the supabase S3 creds

# Sync each bucket
for bucket in documents imaging avatars medications voice-notes case-study-exports shared-exports; do
  echo "=== $bucket ==="
  rclone sync --progress halaty_old:$bucket halaty_new:$bucket
done
```

**Path C — accept the data loss (only OK pre-launch with no real user data):**

Skip Storage migration. Existing avatar URLs / document URLs will 404. Users re-upload as needed.

---

## Phase 5 — Update env vars in 4 places (10 min)

### 5.1 Local `.env.production`

```bash
cd ~/projects/halaty-ai/halaty-saas
nano .env.production
```

Replace these lines with the new values from Phase 1.2:

```
NEXT_PUBLIC_SUPABASE_URL=https://NEW-REF.supabase.co
SUPABASE_URL=https://NEW-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...NEW
SUPABASE_SERVICE_ROLE_KEY=eyJhbGc...NEW
SUPABASE_JWT_SECRET=...NEW
SUPABASE_DB_HOST=aws-0-eu-central-1.pooler.supabase.com
SUPABASE_DB_USER=postgres.NEW-REF
SUPABASE_DB_PASSWORD=...NEW
DATABASE_URL=postgresql://postgres.NEW-REF:...NEW@aws-0-eu-central-1.pooler.supabase.com:5432/postgres
```

Verify:
```bash
grep -nE "^(NEXT_PUBLIC_SUPABASE_|SUPABASE_|DATABASE_URL)" .env.production
```

### 5.2 Coolify env panel

Open Coolify → your application → **Environment Variables**. For **each** affected service (web, ai-v3-api, ai-v3-worker, ai-v3-voice-agent, litellm, prefect), update the same vars.

Coolify shows env at the application level (shared) or per-resource. Update wherever they live.

After saving, Coolify **automatically restarts the affected containers** (~30-60 sec each). Don't redeploy yet — we still need to update GitHub Secrets first.

### 5.3 GitHub Secrets

```bash
cd ~/projects/halaty-ai/halaty-saas

# Update the only two NEXT_PUBLIC_* Supabase secrets
gh secret set NEXT_PUBLIC_SUPABASE_URL --repo AzeezEbrahim/halaty < <(echo -n "https://NEW-REF.supabase.co")
gh secret set NEXT_PUBLIC_SUPABASE_ANON_KEY --repo AzeezEbrahim/halaty < <(echo -n "eyJhbGc...NEW")

# Verify
gh secret list --repo AzeezEbrahim/halaty | grep SUPABASE
```

These get baked into the web Docker image **at build time**. Coolify pulling the existing image won't pick them up — we need a fresh build (Phase 7).

---

## Phase 6 — Update Google OAuth (5 min)

1. https://console.cloud.google.com → APIs & Services → Credentials → click your OAuth 2.0 Client
2. **Authorized redirect URIs** → click **Add URI** → paste:
   ```
   https://NEW-REF.supabase.co/auth/v1/callback
   ```
3. Keep the OLD one for now (you'll remove it after verifying)
4. Save

If you have a custom domain set up later (`auth.halaty.org`), add that too.

---

## Phase 7 — Trigger build + deploy (10 min)

The web Docker image has `NEXT_PUBLIC_SUPABASE_URL` baked in at build time. Even though Coolify env panel has the new value, the running web container is using the OLD baked value until we ship a new image.

```bash
cd ~/projects/halaty-ai/halaty-saas
git checkout main
git pull origin main

# Trigger build with empty commit (or merge a real change from develop if one exists)
git commit --allow-empty -m "chore: trigger build for Supabase migration to Frankfurt"
git push origin main
```

Watch the build:
```bash
gh run watch
```

Expected timeline:
- GitHub Actions build: ~3-5 min (cache-warm) or ~10 min (cold)
- Coolify webhook fires
- Coolify pulls new image: ~2 min
- Containers restart with new image: ~1 min

Total: ~6-15 min from `git push` to halaty.org serving from Frankfurt.

---

## Phase 8 — Verify (10 min)

Run each check. If any fail, see [Troubleshooting](#troubleshooting) below.

### 8.1 halaty.org loads fast

```bash
for i in 1 2 3; do
  curl -sS -o /dev/null -w "attempt $i: HTTP %{http_code} (%{time_total}s)\n" -m 30 https://halaty.org/
done
```

Expected: 3 × `HTTP 200` in ~0.5–2s each (was 3-30s with Tokyo). If still slow → see Troubleshooting 8.

### 8.2 Sign in with existing user

In incognito: go to halaty.org/auth/sign-in → use a known migrated user → should land on /dashboard.

### 8.3 Sign in with Google OAuth

In incognito: halaty.org/signup → Sign in with Google → should redirect to halaty.org/dashboard.

If it redirects to a `NEW-REF.supabase.co` page that says "redirect_to is not allowed" → fix Phase 3.1 (URL Configuration).

### 8.4 LiteLLM database connectivity

```bash
ssh -o StrictHostKeyChecking=no root@100.119.219.27 "docker logs --tail 20 litellm-vh9rtbv2p30la472ceps7mly 2>&1 | tail -20"
```

Expected: no `connection refused` or `password authentication failed` errors. LiteLLM should report it's serving requests.

### 8.5 Prefect database connectivity

```bash
ssh -o StrictHostKeyChecking=no root@100.119.219.27 "docker logs --tail 20 prefect-vh9rtbv2p30la472ceps7mly 2>&1 | tail -20"
```

Expected: prints normal Prefect server logs. If it spams `connection refused` → Coolify env for prefect service still has old `SUPABASE_DB_*` values.

### 8.6 ai-v3 worker LISTEN/NOTIFY

```bash
ssh root@100.119.219.27 "docker logs --tail 20 ai-v3-worker-vh9rtbv2p30la472ceps7mly | tail -10"
```

Expected: `worker_listening channel=new_extraction_job`. If you see `Network is unreachable` → the worker's `DATABASE_URL` env in Coolify still points at Tokyo.

### 8.7 Upload a test document

Sign in → upload a small image (1-2 MB JPG) → verify it processes through the pipeline (Documents page should show the new entry within 1-2 min).

### 8.8 Storage URL works

Click the avatar / document preview → image should load (no 404). If 404 → Storage migration (Phase 4.4) is incomplete.

---

## Phase 9 — Cleanup (after 7 days of stability)

Once you're confident the new project is solid:

### 9.1 Remove the OLD redirect URI from Google Cloud
Google Console → OAuth client → remove `https://OLD-REF.supabase.co/auth/v1/callback`.

### 9.2 Pause / delete the OLD Supabase project
Supabase Dashboard → OLD project → Settings → General → **Pause project** first (so you can resurrect for a few weeks if needed). After 1-2 months, **Delete project**.

### 9.3 Remove `.env.production` backup of old values
You backed it up in Phase 0.1, right? Delete that file once you're sure.

---

## Rollback procedure

If anything breaks badly in Phase 7 or 8 and you need to revert to Tokyo:

1. Revert env in **Coolify panel** to OLD values (you have the screenshot from Phase 0.2)
2. Revert env in **`.env.production`** locally
3. Revert **GitHub Secrets** to OLD values (`gh secret set NEXT_PUBLIC_SUPABASE_URL ...`)
4. Push an empty commit to main to rebuild with OLD values:
   ```bash
   git commit --allow-empty -m "rollback: revert to OLD Supabase project"
   git push origin main
   ```
5. Wait ~10 min for build + deploy
6. The OLD project still has all the data (it's been running the whole time as fallback)

The cost of this rollback: ~15-30 min downtime same as the cutover. Test the migration in a low-traffic window so a rollback isn't catastrophic.

---

## Troubleshooting

### "Failed to find route" / 404 on auth callback after migration
Phase 3.1 — Auth → URL Configuration → Site URL is wrong, or Phase 6 missed adding the new redirect URI to Google.

### `password authentication failed for user "postgres.NEW-REF"`
- DB password copy-paste error in `.env.production` or Coolify env
- OR you used the Direct connection user (just `postgres`) instead of the Session pooler user (`postgres.NEW-REF` with the dot)

### LiteLLM container stuck in restart loop after migration
LiteLLM uses Prisma which expects prepared statements. You're either:
- Using the Transaction pooler (port 6543) → switch to Session pooler (5432)
- Database `litellm` doesn't exist in the new project → re-run Phase 2.3

### Worker logs `Network is unreachable`
Worker's `DATABASE_URL` in Coolify env still points to old project. Update it.

### halaty.org still slow after migration
- Run Phase 8.1 multiple times in a row → if first hit is slow but subsequent are fast → Cloudflare's cold connection pool, will warm up in 5-10 min
- If sustained slow → check `docker stats` on box to see which container is busy
- If api.halaty.org/health is fast (<2s) but halaty.org is slow → it's Next.js SSR doing too many sequential queries (separate problem, not solved by migration)

### `pg_dump` fails with permission errors on some auth tables
Add `--exclude-table=auth.<table_name>` for each. Supabase locks down some internal tables. Excluded auth tables are recreated by the supabase platform on the new project.

### Storage URLs in DB still point to OLD project
Run a one-shot SQL in the NEW project to rewrite avatar URLs that have the old project ref baked in:
```sql
UPDATE public.profiles
   SET avatar_url = REPLACE(avatar_url, 'OLD-REF.supabase.co', 'NEW-REF.supabase.co')
 WHERE avatar_url LIKE '%OLD-REF.supabase.co%';
```
Repeat for any other table that stores Supabase URLs.

---

## Time-box your migration

If you're not done within 4 hours, **rollback to OLD** and try again on a different day. Don't push through tired and break something. Keep the OLD project alive — that's your safety net.
