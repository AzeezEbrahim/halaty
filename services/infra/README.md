# AI Infrastructure

Shared Docker services for the AI pipeline: LiteLLM (LLM gateway), Ollama (local OCR), Redis (embedding cache), Prefect (pipeline orchestration), and LiveKit (voice chat transport).

## LiteLLM

LiteLLM sits between `ai-v3` and all LLM providers as a unified gateway. It handles routing, fallbacks, retries, cost tracking, and embedding caching.

## Architecture

```
apps/web (Next.js)  →  ai-v3 (:8000)  →  LiteLLM (:4000)  →  Gemini / Zhipu / Ollama
```

**All 16 AI calls** route through LiteLLM. Ollama uses the `ollama_chat/` provider — LiteLLM translates OpenAI vision format to Ollama's native `images:[]` format automatically.

## Model Aliases

| Alias | Provider Model | Used For |
|-------|---------------|----------|
| `gemini-flash` | `gemini/gemini-3.1-flash-lite-preview` | Extraction, canonical, normalization, chat, vision |
| `gemini-flash-lite` | `gemini/gemini-3.1-flash-lite-preview` | Prefill, simple tasks |
| `gemini-embedding` | `gemini/gemini-embedding-001` | Canonical mapping, RAG, document chunks |
| `glm-ocr-local` | `ollama_chat/glm-ocr` | Primary OCR (local Ollama) |
| `glm-ocr-cloud` | `openai/glm-ocr` (via Zhipu) | OCR fallback when Ollama is down |

## Fallbacks

| Trigger | Primary | Fallback |
|---------|---------|----------|
| Rate limit / 500 / timeout | `gemini-flash` | `glm-ocr-cloud` |
| Rate limit / 500 / timeout | `gemini-flash-lite` | `gemini-flash` |
| Rate limit / 500 / timeout | `glm-ocr-local` | `glm-ocr-cloud` → `gemini-flash` |
| Context window exceeded | `gemini-flash-lite` | `gemini-flash` |
| Content policy violation | `gemini-flash` | `glm-ocr-cloud` |

## Local Development

### Prerequisites

- Docker
- Supabase running locally (`pnpm db:start`)
- API keys in `services/ai-v3/.env` (`GEMINI_API_KEY`, optionally `GLM_API_KEY`)
- NVIDIA GPU + drivers (for Ollama local OCR). CPU-only: remove the `deploy.resources` block from `docker-compose.yml`

### First-time setup

```bash
# 1. Create separate databases for LiteLLM and Prefect
docker exec supabase_db_halaty psql -U postgres -c "CREATE DATABASE litellm;"
docker exec supabase_db_halaty psql -U postgres -c "CREATE DATABASE prefect;"

# 2. Copy .env.example to .env (already has local dev defaults)
cp .env.example .env

# 3. Start (Ollama + Redis + LiteLLM + Prefect — pulls glm-ocr model automatically on first run)
docker compose up -d
```

On first startup, `ollama-pull` downloads the GLM-OCR model (~4GB). This is a one-shot container — it runs once and exits. Subsequent `docker compose up -d` starts instantly.

### Start / Stop

```bash
docker compose up -d       # Start
docker compose down        # Stop
docker compose logs -f     # Tail logs
```

### Verify

```bash
# Health check (4 healthy = Gemini x3 + Ollama, 1 unhealthy = GLM cloud if no balance)
curl -s http://localhost:4000/health \
  -H "Authorization: Bearer sk-halaty-local-dev" | python3 -m json.tool

# Chat completion
curl -s http://localhost:4000/v1/chat/completions \
  -H "Authorization: Bearer sk-halaty-local-dev" \
  -H "Content-Type: application/json" \
  -d '{"model":"gemini-flash","messages":[{"role":"user","content":"hi"}],"max_tokens":5}'

# Embeddings (must return 768 dimensions)
curl -s http://localhost:4000/v1/embeddings \
  -H "Authorization: Bearer sk-halaty-local-dev" \
  -H "Content-Type: application/json" \
  -d '{"model":"gemini-embedding","input":"test","dimensions":768}'
```

### UI Dashboard

Open http://localhost:4000/ui — manage models, view costs, test requests.

Login with master key from `.env` (`sk-halaty-local-dev` by default).

## Configuration

### Files

| File | Purpose |
|------|---------|
| `config.yaml` | Model routing, fallback chains, cache settings. Bootstrap config; UI overrides take precedence when `store_model_in_db: true`. |
| `docker-compose.yml` | Ollama + LiteLLM + Redis + Prefect + LiveKit containers with host networking. |
| `.env` | LiteLLM-specific secrets (master key, database URL, Redis). Not committed. |
| `.env.example` | Template for `.env`. |

### Environment Variables

All LiteLLM settings live in a single **`.env`** file in this directory.

| Variable | Purpose |
|----------|---------|
| `LITELLM_MASTER_KEY` | Dashboard auth + API key |
| `LITELLM_SALT_KEY` | Encryption salt |
| `DATABASE_URL` | LiteLLM's own PostgreSQL database |
| `REDIS_HOST` / `REDIS_PORT` | Embedding cache |
| `GEMINI_API_KEY` | Gemini API access |
| `GLM_API_KEY` | Zhipu cloud OCR |
| `GLM_BASE_URL` | Zhipu API endpoint |
| `OLLAMA_BASE_URL` | Ollama local server (glm-ocr-local model) |

### Database

LiteLLM uses a **separate `litellm` database** (not the Halaty `postgres` database) to store its own tables (spend tracking, virtual keys, model configs). This avoids polluting Halaty's schemas.

Prefect uses a **separate `prefect` database** for flow run history, task states, and scheduling metadata.

```bash
# Create them once (first-time setup):
docker exec supabase_db_halaty psql -U postgres -c "CREATE DATABASE litellm;"
docker exec supabase_db_halaty psql -U postgres -c "CREATE DATABASE prefect;"
```

## Features

- **Unified routing** — Single OpenAI-compatible endpoint for all providers
- **Automatic fallbacks** — Rate limits, errors, context window, content policy
- **Embedding cache** — Redis-backed, only caches embeddings (not completions with health data)
- **Cost tracking** — Per-model and per-key spend breakdown in UI
- **HIPAA-adjacent** — `turn_off_message_logging: true` redacts message content from logs
- **Retries** — 2 automatic retries with 60s cooldown after 3 failures

## Cloud Deployment

LiteLLM needs to be reachable by `ai-v3`. In production, deploy LiteLLM as a separate service.

### RunPod (GPU workloads)

RunPod is for GPU-heavy inference (like running Ollama models). LiteLLM itself is CPU-only, so RunPod is not ideal for it — but if ai-v3 is already on RunPod:

```bash
# Option A: Run LiteLLM as a sidecar in the same pod
# In your RunPod template, add a second container or run as background process:
pip install litellm[proxy]
litellm --config /app/config.yaml --port 4000 &

# Option B: Run LiteLLM on a cheap CPU pod and point ai-v3 to it
# Set in ai-v3's .env:
LITELLM_URL=http://<litellm-pod-ip>:4000
```

### Render

```yaml
# render.yaml
services:
  - type: web
    name: halaty-litellm
    runtime: docker
    dockerfilePath: ./Dockerfile  # See below
    envVars:
      - key: LITELLM_MASTER_KEY
        sync: false
      - key: LITELLM_SALT_KEY
        sync: false
      - key: DATABASE_URL
        fromDatabase:
          name: litellm-db
          property: connectionString
      - key: GEMINI_API_KEY
        sync: false
      - key: GLM_API_KEY
        sync: false
      - key: GLM_BASE_URL
        value: https://api.z.ai/api/coding/paas/v4
      - key: REDIS_HOST
        fromService:
          name: litellm-redis
          type: redis
          property: host
      - key: REDIS_PORT
        fromService:
          name: litellm-redis
          type: redis
          property: port

databases:
  - name: litellm-db
    plan: starter

  - name: litellm-redis
    plan: starter

# Dockerfile for Render:
# FROM ghcr.io/berriai/litellm:main-latest
# COPY config.yaml /app/config.yaml
# CMD ["--config", "/app/config.yaml", "--port", "4000"]
```

Then set `LITELLM_URL=https://halaty-litellm.onrender.com` in ai-v3's env.

### Railway

```bash
# 1. Create a new Railway project
railway init

# 2. Deploy LiteLLM Docker image
railway add --name litellm
railway link litellm
railway volume add --name redis-data  # For Redis

# 3. Set env vars in Railway dashboard:
#    LITELLM_MASTER_KEY, LITELLM_SALT_KEY, DATABASE_URL (Railway Postgres),
#    GEMINI_API_KEY, GLM_API_KEY, GLM_BASE_URL,
#    REDIS_HOST, REDIS_PORT (Railway Redis)

# 4. Deploy
railway up

# 5. Set in ai-v3's env:
LITELLM_URL=https://litellm-production-xxxx.up.railway.app
```

### Generic Docker / VPS

```bash
# 1. Copy files to server
scp config.yaml .env docker-compose.yml user@server:~/litellm/

# 2. Edit .env on server:
#    - Set real LITELLM_MASTER_KEY (generate: openssl rand -hex 32)
#    - Set DATABASE_URL to production PostgreSQL
#    - Set REDIS_HOST/PORT to production Redis

# 3. Create a separate docker-compose for production (no ai-v3/.env dependency):
#    Instead of env_file: ../ai-v3/.env, set GEMINI_API_KEY etc directly in .env

# 4. Start
docker compose up -d
```

### Production Checklist

- [ ] Generate a strong `LITELLM_MASTER_KEY` (`openssl rand -hex 32`)
- [ ] Generate a strong `LITELLM_SALT_KEY` (`openssl rand -hex 32`)
- [ ] Use a dedicated PostgreSQL database (not shared with Halaty)
- [ ] Use managed Redis (e.g., Railway Redis, Render Redis, Upstash)
- [ ] Set `LITELLM_URL` in ai-v3's production env to the LiteLLM service URL
- [ ] Set `LITELLM_API_KEY` in ai-v3 to match `LITELLM_MASTER_KEY`
- [ ] Remove `--detailed_debug` from the command for production
- [ ] Consider adding rate limits via LiteLLM virtual keys

## Prefect (Pipeline Orchestration)

Prefect 3.x runs as a self-hosted server in the same docker-compose. Each pipeline layer is a Prefect `@task` with retries and timeouts; the full pipeline is a `@flow`.

- **Dashboard**: http://localhost:4200
- **API**: http://localhost:4200/api
- **Database**: `prefect` (separate from Halaty and LiteLLM)
- **Image**: `prefecthq/prefect:3-latest`

The ai-v3 worker connects to Prefect via `PREFECT_API_URL=http://localhost:4200/api`. Pipeline runs show up in the Prefect dashboard with per-layer task status, retries, and timing.

## LiveKit (Voice Chat)

LiveKit is the WebRTC transport layer for real-time voice chat. The Python voice agent connects to LiveKit and uses Gemini Realtime (speech-to-speech) with full health data tool access.

**Note:** LiveKit handles audio transport only — it is NOT an LLM. The LLM (Gemini Realtime) connects directly to Google (bypasses LiteLLM because WebSocket tool calling is not supported via LiteLLM's realtime proxy).

### Architecture

```
Browser ←WebRTC→ LiveKit Server (:7880) ←dispatch→ Python Voice Agent
                                                        ↕
                                                   Gemini Realtime (speech-to-speech)
                                                        ↕
                                                   Supabase (health data tools)
```

### Configuration

| Env Var | Where | Purpose |
|---------|-------|---------|
| `LIVEKIT_URL` | `services/ai-v3/.env` + `apps/web/.env.local` | LiveKit server URL (`ws://localhost:7880` for local) |
| `LIVEKIT_API_KEY` | `services/ai-v3/.env` + `apps/web/.env.local` | API key (`devkey` for local) |
| `LIVEKIT_API_SECRET` | `services/ai-v3/.env` + `apps/web/.env.local` | API secret (`secret` for local) |
| `GOOGLE_API_KEY` | `services/ai-v3/.env` | Google API key for Gemini Realtime (same value as `GEMINI_API_KEY`) |
| `VOICE_AGENT_MODEL` | `services/ai-v3/.env` | Gemini model name (default: `gemini-2.5-flash-native-audio-preview-12-2025`) |
| `VOICE_AGENT_VOICE` | `services/ai-v3/.env` | Voice name: `Puck`, `Charon`, `Kore`, `Fenrir`, `Aoede` (default: `Puck`) |
| `VOICE_AGENT_NAME` | `services/ai-v3/.env` | Agent dispatch name (default: `health-assistant`) |

### Changing the Voice AI Model

To use a different Gemini model, update `VOICE_AGENT_MODEL` in `services/ai-v3/.env`:

```bash
# Example: switch to a newer model when available
VOICE_AGENT_MODEL=gemini-2.5-flash-native-audio-preview-09-2025
```

To switch providers entirely (e.g., OpenAI Realtime), change the plugin import in `services/ai-v3/app/agent/voice_agent.py`:

```python
# Google (current):
from livekit.plugins import google
llm=google.realtime.RealtimeModel(model=settings.voice_agent_model, ...)

# OpenAI (alternative):
from livekit.plugins import openai
llm=openai.realtime.RealtimeModel(model="gpt-4o-realtime-preview", base_url="http://localhost:4000/v1", ...)
```

### Voice Agent Tools

The voice agent has 13 health data tools (mirrors the text chat):

| Tool | Description |
|------|-------------|
| `search_health_records` | Semantic search across embedded documents |
| `get_lab_results` | Lab tests with filtering by name/date/abnormal |
| `get_medications` | Active/past medications |
| `get_vital_signs` | Blood pressure, heart rate, temperature, etc. |
| `get_diagnoses` | Conditions with ICD codes |
| `get_documents` | List uploaded medical documents |
| `get_document_summary` | Details of a specific document |
| `get_profile_health` | Blood type, allergies, chronic conditions |
| `get_voice_notes` | List voice recordings |
| `get_voice_note_transcript` | Transcript of a specific voice note |
| `get_imaging_studies` | CT, MRI, X-ray, ultrasound studies |
| `get_case_studies` | Curated record collections for doctors |
| `get_shares` | Shared links with healthcare providers |

### Running the Voice Agent

```bash
cd services/ai-v3
python3 run_agent.py dev     # development (hot-reload)
python3 run_agent.py start   # production
```

### Production

For production, replace the self-hosted LiveKit server with [LiveKit Cloud](https://cloud.livekit.io) (free tier: 1,000 agent min/month):

1. Create a LiveKit Cloud account
2. Get API Key, Secret, and URL from the dashboard
3. Update `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` in both `.env` files

## Startup Order

1. `pnpm db:start` — Supabase (PostgreSQL for LiteLLM + Prefect tables)
2. `cd services/infra && docker compose up -d` — Ollama + LiteLLM + Redis + Prefect + LiveKit
3. `cd services/ai-v3 && uvicorn app.main:app --port 8000` — ai-v3
4. `cd services/ai-v3 && python -m app.worker` — Worker
5. `cd services/ai-v3 && python3 run_agent.py dev` — Voice agent
6. `pnpm dev` — Next.js
