# Production Deployment Runbook

How Halaty gets to production and how to operate it once it's live.

> **TL;DR**: `git push origin main` → GitHub Actions builds + pushes Docker images to GHCR → webhook tells Coolify on Hetzner → Coolify pulls new images and restarts containers. End-to-end ~5 minutes.

---

## Architecture in one diagram

```
GitHub repo (main branch)
   │
   │  push / merge
   ▼
GitHub Actions ── builds ──► ghcr.io/${IMAGE_OWNER}/halaty-{web,ai-v3}:{latest, sha-xxxxxxx}
   │                                            │
   │  webhook                                   │  pull
   ▼                                            ▼
┌─────────────────────────────────────────────────┐
│ Coolify on Hetzner CX33 (Falkenstein DE)        │
│   Traefik + Let's Encrypt SSL                   │
│   web (3000) · ai-v3-{api,worker,voice-agent}   │
│   litellm · prefect · redis                     │
│   (litellm + prefect connect OUT to Supabase    │
│    Cloud Postgres for their own databases)      │
└─────────────────────────────────────────────────┘
              │
              ├──► Supabase Cloud  (auth, db, storage)
              ├──► Gemini API       (LLM, vision, embeddings, realtime voice)
              ├──► Modal            (PaddleOCR on T4 GPU, on-demand)
              └──► LiveKit Cloud    (voice transport)
```

For the full deploy plan that produced this architecture, see `~/.claude/plans/tranquil-petting-valley.md`.

---

## First-time setup (one-off, ~3 hours total)

### 1. Get all the accounts (do these in parallel — DNS + Resend take time to propagate)

| Service | What you create | Notes |
|---|---|---|
| Cloudflare Registrar | `halaty.org` | At-cost (~$10/yr). Don't use GoDaddy. |
| Supabase Cloud | Project (Pro plan, region = same as Hetzner) | Save URL, anon key, service role key, JWT secret. |
| Hetzner Cloud | Account (don't provision a box yet) | |
| LiveKit Cloud | Build-tier project | Save URL, API key, secret. |
| Google AI Studio | `GEMINI_API_KEY` | Same key works for chat, vision, embeddings, realtime voice. |
| Whop | Production company + 4 plan IDs + webhook secret + API key | You already have sandbox; create production now. |
| Resend | API key + verified sender domain | DNS verification can take hours — start early. |
| Modal | Account at modal.com | Free tier; gives you the $30/mo compute credit. |
| Sentry (optional) | DSN + auth token | |

### 2. Apply schema + create extra databases in Supabase Cloud

```bash
pnpm dlx supabase@2 link --project-ref YOUR-PROJECT-REF
pnpm db:build
pnpm dlx supabase@2 db push          # NOT db:reset — never run reset on cloud
pnpm db:generate                      # regenerate TypeScript types
```

In the Supabase dashboard → **SQL Editor**, create the two extra databases that LiteLLM and Prefect need (same pattern as your dev setup):

```sql
CREATE DATABASE litellm;
CREATE DATABASE prefect;
```

You'll end up with three databases inside one Supabase Postgres cluster:
- `postgres` — Halaty user data (RLS, auth, storage)
- `litellm` — LiteLLM spend logs / model store
- `prefect` — Prefect flow runs

Grab the **Session Pooler** connection details from Supabase dashboard → Project Settings → Database → "Connection string" → **Session pooler** tab.

Use the Session Pooler (NOT direct, NOT transaction pooler) because:
- **Direct** (`db.<ref>.supabase.co:5432`) is IPv6-only since 2024 → fails from Docker bridge networks unless you enable IPv6 in the Docker daemon. Avoid.
- **Transaction pooler** (port 6543) breaks prepared statements that LiteLLM (Prisma) and Prefect (asyncpg) both depend on. Avoid.
- **Session pooler** (port 5432 on `aws-0-<region>.pooler.supabase.com`) is IPv4 + holds the connection for the full session, so prepared statements work. ✓

You'll need:
- `SUPABASE_DB_HOST` — `aws-0-<region>.pooler.supabase.com` (e.g. `aws-0-eu-central-1.pooler.supabase.com` for Frankfurt)
- `SUPABASE_DB_USER` — `postgres.<your-ref>` (note the dot — unique to the pooler)
- `SUPABASE_DB_PASSWORD` — the database password (Project Settings → Database → Password; different from JWT secret / anon key)

Then in the Supabase dashboard:
- **Storage**: create the buckets (`documents`, `imaging`, `avatars`, `medications`, `voice-notes`, `case-study-exports`, `shared-exports`) — see `packages/supabase/src/storage/buckets.ts` for the full list
- **Auth**: Site URL = `https://halaty.org`, configure email templates

### 3. Deploy the Modal OCR app (one-time)

```bash
pip install modal
modal token new                    # opens browser, OAuth flow
modal deploy services/ai-v3/app/pipeline/gpu/ocr_modal.py
```

Grab the token credentials for Coolify:
```bash
modal token current --json   # outputs token_id and token_secret
```

Save these as `MODAL_TOKEN_ID` and `MODAL_TOKEN_SECRET`.

### 4. Set GitHub repo secrets

Settings → Secrets and variables → Actions → New repository secret. Add **all** of:

| Secret | Source |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project settings |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase API settings |
| `NEXT_PUBLIC_APP_URL` | `https://halaty.org` |
| `NEXT_PUBLIC_WHOP_COMPANY_ID` | Whop production company |
| `NEXT_PUBLIC_WHOP_PLAN_BASIC_MONTHLY` / `_BASIC_YEARLY` / `_FAMILY_MONTHLY` / `_FAMILY_YEARLY` | Whop plan IDs |
| `NEXT_PUBLIC_WHOP_SANDBOX` | `false` |
| `SENTRY_AUTH_TOKEN` | Sentry → Settings → Auth Tokens (optional) |

Note: `COOLIFY_WEBHOOK_URL` and `COOLIFY_API_TOKEN` get added in step 7, after Coolify exists.

### 5. Provision Hetzner CX33 + install Coolify

In the Hetzner Cloud console:
- Create CX33 (4 vCPU / 8 GB RAM / Ubuntu 24.04 LTS / Falkenstein DE — match your Supabase region)
- Add your SSH key
- Note the IPv4 address

```bash
ssh root@<vps-ip>
curl -fsSL https://cdn.coolify.io/coolify/install.sh | bash
```

After install (~5 min), open `http://<vps-ip>:8000`, create the admin account.

### 6. DNS (Cloudflare)

Add A records pointing at the VPS IP:
- `halaty.org` → `<vps-ip>` (proxy off)
- `api.halaty.org` → `<vps-ip>` (proxy off)
- `coolify.halaty.org` → `<vps-ip>` (proxy off — for the Coolify dashboard)
- *(optional)* `prefect.halaty.org`, `litellm.halaty.org` → `<vps-ip>` (basic-auth gated in Coolify)

> Cloudflare proxy must be **off (DNS only / grey cloud)** for Coolify to provision Let's Encrypt certs.

### 7. Wire Coolify → GHCR + GitHub

**Generate a GitHub PAT (classic) with `read:packages` scope.**

In Coolify UI:
1. **Sources → Docker Registries → Add** → type GHCR, username = your GitHub username (same as `IMAGE_OWNER` in `.env`), token = your PAT
2. **Sources → GitHub** → connect via OAuth, select your repo
3. **New Resource → Docker Compose**
   - Repository: `halaty-ai/halaty-saas`
   - Branch: `main`
   - Compose file: `compose.prod.yml`
4. **Configuration → Domains**: set
   - `web` → `halaty.org`
   - `ai-v3-api` → `api.halaty.org`
   - *(optional)* `prefect` → `prefect.halaty.org` + add basic-auth middleware
   - *(optional)* `litellm` → `litellm.halaty.org` + add basic-auth middleware
5. **Configuration → Environment Variables**: paste every value from `.env.production.example` (filled with real prod values) into the per-service env panel
6. **Webhooks → Deploy webhook**: copy the URL + token
7. Back in GitHub → Settings → Secrets → add:
   - `COOLIFY_WEBHOOK_URL` (from step 6)
   - `COOLIFY_API_TOKEN` (from step 6)

### 8. First deploy

In Coolify, hit **Deploy**. First deploy:
- Pulls images from GHCR (~2 min)
- Connects LiteLLM + Prefect to Supabase Cloud Postgres (the `litellm` and `prefect` databases you created in step 2). LiteLLM auto-creates its tables on first connect; Prefect runs its migrations.
- Starts all containers
- Provisions Let's Encrypt cert via Traefik (~30 s after first request to the domain)

Watch the logs in Coolify UI. When it shows all services healthy:
- `https://halaty.org` should load
- `https://api.halaty.org/health` should return 200

### 9. Wire Whop production webhook

In Whop dashboard → Production company → Webhooks, set destination:
```
https://halaty.org/api/webhooks/whop
```

### 10. Smoke-test every flow

Run the full checklist:
- [ ] Sign up → 2FA email arrives → dashboard loads
- [ ] Add profile → upload a small PDF → Prefect dashboard shows pipeline complete → entities appear in DB
- [ ] Text chat with records → response < 3s
- [ ] Voice chat → mic permission → Gemini Realtime responds
- [ ] Create case study → share link → opens in incognito
- [ ] Whop sandbox checkout → webhook fires → `subscriptions` row created
- [ ] LiteLLM dashboard at internal subdomain shows spend logs
- [ ] Prefect dashboard shows recent flow runs

If anything fails, check `Troubleshooting` below.

---

## Day-to-day deploys

```bash
git checkout main
git merge develop                    # or merge a feature PR
git push origin main
```

That's it. The flow:
1. GitHub Actions starts (~10 s)
2. Builds `web` + `ai-v3` images in parallel (~3–5 min with cache hits)
3. Pushes both to GHCR with `latest` + `sha-<short>` tags
4. Triggers Coolify webhook
5. Coolify pulls new images (~30–60 s) and restarts changed containers (~10 s each)

Monitor in:
- **GitHub** → Actions tab
- **Coolify** → Application → Deployments

---

## Rollback in 60 seconds

If a deploy is broken and you need to revert:

1. Open Coolify → your application → **Configuration → Environment Variables**
2. Find `IMAGE_TAG`, change it from `latest` to a previous SHA tag like `sha-abc1234`
3. Hit **Redeploy**

Coolify pulls the older image and restarts. Done.

To find a recent SHA: GitHub → Packages → halaty-web (or halaty-ai-v3) → tags list shows all `sha-xxxxxxx` versions with timestamps.

> Once you're satisfied the rollback is good, **delete the broken commit from main with a new revert commit** so subsequent `latest` builds are clean.

---

## Operating the live system

### SSH into the box
```bash
ssh root@<vps-ip>
```

### View container logs
Two ways:

**Coolify UI** (preferred): Application → service → Logs tab. Live tail with filtering.

**Direct on the box**:
```bash
docker ps                                              # list running containers
docker logs -f --tail 200 <container-name>             # tail logs
docker compose -f compose.prod.yml logs -f ai-v3-api  # tail one service
```

### Update an env var without rebuilding
Coolify UI → Application → Configuration → Environment Variables → edit → Save. Coolify restarts the affected container in seconds.

For **AI configuration changes** (model swaps, fallback chains): edit `services/infra/config.yaml`, commit, push to `main`. Coolify rebuilds and restarts only the `litellm` container.

For **prompt changes**: edit `services/infra/prompts/*.md`, commit, push to `main`. The new image bakes in the prompt (since `services/ai-v3/Dockerfile` does `COPY app ./app`). LiteLLM gets a fresh container after webhook fires.

### Adding a new LLM provider (no code change)
1. Edit `services/infra/config.yaml` — add to `model_list` and (optionally) `fallbacks`
2. Add the provider's API key to Coolify env (e.g., `ANTHROPIC_API_KEY`)
3. Commit + push to `main`
4. After webhook fires, only `litellm` container restarts (~5 s)

You can also experiment via the LiteLLM dashboard at the internal subdomain — `store_model_in_db: true` is on, so models added via UI persist in postgres. Backport to `config.yaml` once you're happy.

### Apply Supabase schema changes
```bash
# locally, on your laptop
pnpm db:build                               # rebuild migration files
pnpm dlx supabase@2 db push                 # push to cloud
pnpm db:generate                            # regenerate TS types
git add . && git commit -m "feat(db): …" && git push origin main
# Actions rebuilds web with new types; Coolify redeploys
```

> Never run `pnpm db:reset` against cloud Supabase — it nukes data.

### Manually trigger a redeploy without a code change
```bash
git commit --allow-empty -m "chore: trigger redeploy" && git push origin main
# or, in Coolify UI: Application → Redeploy button
```

### Check Modal usage / spend
```bash
modal app list                               # list deployed apps
modal app stats halaty-ocr                   # GPU minutes, invocations, etc.
```
Or visit https://modal.com → dashboard → your `halaty-ocr` app.

---

## Cost dashboard (where to look)

| Service | Where | What to watch |
|---|---|---|
| Hetzner | Hetzner console → Server | CPU graph, RAM graph, disk |
| Supabase | Supabase dashboard → Usage | DB size, file storage, egress, MAU |
| LiteLLM | `https://litellm.halaty.org/ui` (or whatever subdomain) | Spend per model, per provider |
| Modal | https://modal.com → Apps | GPU seconds, free credit remaining |
| LiveKit | LiveKit Cloud → Project | Agent minutes, WebRTC minutes, GB egress |
| Resend | Resend dashboard | Emails sent, bounces |
| Whop | Whop dashboard → Subscriptions | MRR, churn, refunds |

---

## Troubleshooting

### `manifest unknown` when Coolify pulls
Your GHCR PAT doesn't have `read:packages` scope. Regenerate it and update the registry credential in Coolify.

### Container restarts in a loop
1. Coolify UI → service → Logs — find the actual error
2. Common causes:
   - Env var typo (e.g., `SUPBASE_URL` instead of `SUPABASE_URL`)
   - LiteLLM can't reach Supabase Postgres — verify `SUPABASE_DB_HOST/PORT/USER/PASSWORD/SUPABASE_LITELLM_DB` and that you ran `CREATE DATABASE litellm;` in Supabase SQL Editor
   - Prefect can't reach Supabase Postgres — same check, but for `SUPABASE_PREFECT_DB`
   - ai-v3 worker can't reach Supabase (check `SUPABASE_SERVICE_ROLE_KEY`)

### "Modal token not found" in ai-v3 logs (when `OCR_BACKEND=modal`)
- Verify `MODAL_TOKEN_ID` and `MODAL_TOKEN_SECRET` are set in Coolify env for `ai-v3-api`, `ai-v3-worker`, AND `ai-v3-voice-agent`
- Verify Modal app is deployed: `modal app list` should show `halaty-ocr`
- Quick local test: `OCR_BACKEND=modal python -c "from app.pipeline.gpu.ocr_modal import ocr_page; print(ocr_page.remote(b'<small png>', 'en'))"`

### Pipeline jobs stuck in `pending`
- Check `ai-v3-worker` is running and healthy in Coolify
- Check Prefect dashboard for failed flow runs
- Check `processing_jobs` table in Supabase: `SELECT id, status, error FROM processing_jobs ORDER BY created_at DESC LIMIT 10;`

### Voice agent doesn't connect
- Verify `LIVEKIT_URL` is `wss://` (not `ws://`) and points at LiveKit Cloud
- Check `ai-v3-voice-agent` logs — should show "registered worker" on startup
- Browser console: any errors when calling LiveKit `getUserMedia`?

### Whop webhook not firing
- Verify webhook URL in Whop dashboard matches `https://halaty.org/api/webhooks/whop` exactly
- Check `billing_webhook_events` table — duplicate event_ids are silently dropped (idempotency)
- Whop dashboard shows webhook delivery history with HTTP response codes

### Disk filling up on the VPS
```bash
ssh root@<vps-ip>
df -h
docker system df                             # see Docker space usage
docker system prune -a --volumes             # destructive — confirms before deleting
```
Coolify also runs its own cleanup on a schedule.

---

## Backups

| Data | Backup mechanism |
|---|---|
| User medical data (Supabase) | Supabase Pro PITR — 7 days included automatically |
| Uploaded files (Supabase Storage) | Supabase Pro daily snapshots |
| LiteLLM spend logs (`litellm` DB in Supabase Cloud) | Supabase Pro PITR (7 days, automatic) |
| Prefect flow runs (`prefect` DB in Supabase Cloud) | Same Supabase PITR |
| OS / Coolify config | Hetzner weekly snapshot — enable via Hetzner console (~$1.50/mo for CX33) |
| Coolify config | Coolify auto-backs up `/data/coolify/` to its own volume; export weekly via Coolify UI |

To restore from a Hetzner snapshot: Hetzner console → server → Snapshots → "Restore". Box reboots from snapshot in ~2 min.

---

## What's NOT in this runbook (deferred until launch)

- LLM pipeline restructuring
- Cloudflare R2 storage migration (Stage 2: when Supabase storage > 70 GB)
- DeepSeek-OCR / DeepSeek-V3 fallback wiring
- Voice-mode tiering by subscription plan
- Automated rollback workflow in GitHub Actions
- Prefect work pools beyond defaults
- Compliance / HIPAA hardening

These are tracked as Stage 2 items in `~/.claude/plans/tranquil-petting-valley.md`.
