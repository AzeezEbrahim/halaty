# Free showcase deploy — Vercel Hobby + Supabase Free

A **$0, reversible** way to keep Halaty online as a browsable demo after shutting
down the Hetzner box and downgrading Supabase to Free.

> **Reversibility is the whole point.** Nothing here deletes the Hetzner stack,
> `compose.prod.yml`, or the Python `services/*` code. The switch is entirely
> **env vars + DNS** plus three tiny env-gated code tweaks that don't change
> Hetzner/local behavior. See [Revert](#revert-to-hetzner-paid) and
> [Run locally](#run-locally) at the bottom.

## What works vs. what's dormant

| Feature | On the free showcase |
|---|---|
| Browse records, dashboards, profiles, family | ✅ works |
| Auth + email 2FA | ✅ works (**needs Resend** — see below) |
| Upload files to Supabase Storage | ✅ works (file is stored) |
| AI **text** chat assistant | ✅ works (→ Gemini direct; loses semantic/RAG search over docs) |
| Supabase Realtime (notifications) | ✅ works |
| **Document OCR / extraction pipeline** | ⛔ dormant (needs always-on `ai-v3` + worker + Prefect) |
| **Voice chat / consultation rooms** | ⛔ dormant (needs LiveKit agent) |
| **DICOM viewer (OHIF)** | ⛔ dormant (prebuild skipped to fit Hobby build minutes) |
| Admin cost/health pages | ⛔ dormant (read LiteLLM) |

The dormant features' code stays intact — they light back up the moment you
point the env vars at a running backend again.

---

## 1. Vercel project

1. Import the repo at <https://vercel.com/new>.
2. **Root Directory:** `apps/web` (keep "Include files outside root directory" on — it's a pnpm monorepo).
3. **Framework Preset:** Next.js.
4. **Build Command — override to skip the OHIF prebuild** (this is the important one):
   ```
   next build --webpack
   ```
   The package's default `pnpm build` runs a `prebuild` that clones + builds OHIF
   (8–12 min, would blow Hobby's 100 build-min/month and may OOM). Overriding the
   build command bypasses the `prebuild` lifecycle. DICOM viewing is sacrificed;
   everything else builds normally.
5. **Install Command:** leave default (`pnpm install`).
6. Add the env vars from §2, then Deploy.

## 2. Environment variables (Vercel → Settings → Environment Variables)

Set for **Production** (and Preview if you want). Values come from your existing
Supabase project + Google AI Studio + Resend.

**Supabase (managed — unchanged):**
```
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
SUPABASE_SERVICE_ROLE_KEY=<service role key>
SUPABASE_JWT_SECRET=<jwt secret>
```

**App:**
```
NEXT_PUBLIC_APP_URL=https://halaty.org
ADMIN_EMAILS=you@example.com
REGISTRATION_OPEN=false          # recommended — see §6
```

**Chat → Gemini direct (no LiteLLM box):**
```
CHAT_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
CHAT_API_KEY=<your GEMINI_API_KEY>
CHAT_MODEL=gemini-3.1-flash-lite-preview
CHAT_PROVIDER_LABEL=gemini
GEMINI_API_KEY=<your GEMINI_API_KEY>
```
> If `gemini-3.1-flash-lite-preview` ever 400s on the free tier, just change
> `CHAT_MODEL` (e.g. to a current stable `gemini-*-flash`) — no redeploy of code,
> it's read from env at runtime.

**Email / 2FA (REQUIRED — without it nobody, including you, can log in):**
```
RESEND_API_KEY=<resend key>
RESEND_FROM_EMAIL=Halaty <noreply@halaty.org>
CONTACT_EMAIL=you@example.com
```

**Deliberately LEFT UNSET** (this is what makes the backend dormant, cleanly):
- `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` → RAG search no-ops, document endpoints inert.
- `LITELLM_URL`, `LITELLM_API_KEY` → not needed; chat uses `CHAT_BASE_URL`.
- `REDIS_URL` / `REDIS_HOST` → rate limiting falls back to in-memory (fine for one instance).
- `LIVEKIT_*` → voice/rooms dormant.
- `WHOP_*` → billing off (registration closed anyway).
- Sentry / PostHog / GA → optional.

## 3. Downgrade Supabase Pro → Free

1. Dashboard → your project → **Settings → Subscription** → downgrade to Free.
   (Make sure usage is within Free limits first: 500 MB DB, 1 GB storage.)
2. **Drop the now-unused extra databases** (they only served the self-hosted
   LiteLLM/Prefect, which no longer run). In the SQL editor / psql:
   ```sql
   DROP DATABASE IF EXISTS litellm;
   DROP DATABASE IF EXISTS prefect;
   ```
3. **Auth → URL Configuration:** set **Site URL** to `https://halaty.org` and add
   it (plus `https://<project>.vercel.app` during testing) to **Redirect URLs**.
4. Free projects **pause after 7 days of no requests** — set up the keep-alive in §5.

> ⚠️ Free has **no daily backups / PITR**. If the DB holds anything you care
> about, take a manual dump first: `supabase db dump` or a `pg_dump`.

## 4. Let the demo account use chat

`/api/chat` blocks `tier === 'free'` and spends AI credits. Give the account you
log in with a paid tier + credits (one-time, in the SQL editor):
```sql
-- replace with your user's id (users.id, not the auth uuid)
update subscriptions set tier = 'family' where user_id = '<your users.id>';
-- top up credits if your schema tracks them separately
```
(Reversible — set it back to `'free'` anytime. Keep registration closed so this
doesn't hand paid features to strangers.)

## 5. Keep-alive (stop the 7-day pause)

Workflow already added: `.github/workflows/supabase-keepalive.yml` (daily ping).
Add two repo secrets under **Settings → Secrets and variables → Actions**:
```
SUPABASE_URL       = https://<project>.supabase.co
SUPABASE_ANON_KEY  = <anon key>
```
Trigger it once manually (Actions tab → "Supabase keep-alive" → Run workflow) to
confirm it's green. Backup option if the repo goes fully idle for 60+ days:
a free daily job at <https://cron-job.org> hitting `<SUPABASE_URL>/rest/v1/`.

## 6. Custom domain + non-commercial note

- Vercel → **Settings → Domains** → add `halaty.org`; update your DNS per Vercel's
  instructions (A/CNAME). Certs are automatic.
- Vercel Hobby is **non-commercial only**. Keep `REGISTRATION_OPEN=false` and leave
  Whop/billing unset so it's clearly a personal demo, not a live paid product.

## 7. Verify after deploy

- [ ] Home + `/[lang]` landing render
- [ ] Sign in → 2FA email arrives (Resend) → dashboard loads
- [ ] Records/documents/imaging **list** pages render
- [ ] AI text chat returns a reply
- [ ] Imaging *viewer* iframe is blank/404 (expected — OHIF skipped)
- [ ] Upload works (file lands in Storage; no extraction — expected)

---

## Revert to Hetzner (paid)

No code changes needed — the code defaults to the Hetzner stack:

1. Upgrade Supabase back to Pro; recreate `litellm` / `prefect` DBs if needed
   (`CREATE DATABASE litellm; CREATE DATABASE prefect;`).
2. In Coolify, keep the Hetzner env as in `.env.production.example` — i.e.
   **leave `CHAT_BASE_URL` / `CHAT_API_KEY` UNSET** so chat falls back to
   `LITELLM_URL + '/v1'` exactly as before.
3. Point `halaty.org` DNS back at the Hetzner server (remove/withdraw the Vercel
   domain, or just repoint the record).
4. `git push origin main` → the existing GitHub Actions build + Coolify webhook
   redeploy the full stack.

## Run locally

Unchanged. The new env knobs default to the LiteLLM path, so
`services/infra/docker-compose.yml` + `pnpm dev` (per `docs/LOCAL_DEV.md`) work
exactly as before — as long as you **don't** set `CHAT_BASE_URL` in your local
`.env`. Set `AI_SERVICE_URL` locally and document processing / RAG work too.
