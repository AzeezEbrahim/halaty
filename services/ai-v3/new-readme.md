# services/ai-v3 — AI Pipeline Service

> FastAPI backend handling document OCR, extraction, embeddings, chat, and voice.

## IMPORTANT — Read Before Changing Anything

- **All LLM calls route through LiteLLM** at `LITELLM_URL` — never call Google/OpenAI directly (except voice realtime mode).
- **Read `services/infra/new-readme.md`** for LiteLLM model aliases and docker setup.
- **Read `supabase/new-readme.md`** before touching any SQL or DB queries.
- **Config is in `app/config.py`** — all settings come from `.env` via Pydantic. Never hardcode.
- **Credit deduction is BLOCKING** — if credits can't be deducted, the pipeline fails. Don't make it a warning.
- **Search existing code** — there are services, helpers, and patterns for everything. Don't duplicate.

## What's Here

```
app/
├── main.py                   # FastAPI app init, CORS, routes
├── config.py                 # Pydantic Settings — ALL env vars defined here
├── worker.py                 # Background job processor (polls processing_jobs)
├── dependencies.py           # FastAPI dependency injection (auth, DB)
│
├── api/                      # API endpoints
│   ├── documents.py          # /documents/process, /prefill, /fix-lab-result, /deep-analyze
│   ├── chat.py               # /chat — completions with tool execution
│   ├── voice_notes.py        # /voice-notes/transcribe, /embed-standalone
│   └── health.py             # /health
│
├── pipeline/                 # Document processing pipeline
│   ├── orchestrator.py       # Prefect @flow with 7 @tasks (THE main pipeline)
│   └── layers/               # Individual pipeline layers
│       ├── ingestion.py      # File routing, text extraction
│       ├── ocr.py            # PaddleOCR + GLM-OCR (dual or single mode)
│       ├── extraction.py     # LangExtract → Instructor structured extraction
│       ├── canonical.py      # Embedding similarity + LLM arbitration for lab names
│       ├── targeted_vision.py # Vision verify for Tier 3/unmapped labs only
│       ├── normalization.py  # Deterministic unit conversion (~60 test types)
│       ├── embedding.py      # 768-dim Gemini embeddings (doc + row + transcript)
│       ├── validation.py     # Plausibility checks
│       └── vision_verify.py  # Optional full-doc vision (for deep-analyze endpoint)
│
├── agent/                    # Voice chat agent
│   ├── __init__.py
│   └── voice_agent.py        # LiveKit agent with 13 health tools + credit deduction
│
├── services/                 # Shared services
│   ├── llm_client.py         # AsyncOpenAI client → LiteLLM (retries, logging, JSON extraction)
│   ├── supabase_client.py    # Supabase wrapper (query, deduct_credits, match_embeddings)
│   ├── embedding_service.py  # Vector embedding generation
│   └── chat_service.py       # Chat persistence, conversation management
│
├── models/                   # Pydantic models (request/response types)
├── prompts/                  # LLM prompt templates
├── utils/                    # Logging, pagination, batch helpers
├── scripts/                  # Data seeding scripts
└── seed/                     # Canonical concept seed data

run_agent.py                  # Voice agent entry point: `python run_agent.py dev`
pyproject.toml                # Dependencies (FastAPI, PaddleOCR, Prefect, LiveKit, etc.)
```

## Pipeline Architecture

```
Document Upload → Ingestion → OCR → Extraction → Canonical → Vision → Normalization → Embedding → Save
```

Each layer is a Prefect `@task` with retries. The full pipeline is a Prefect `@flow`.
Dashboard: Prefect at `:4200` (see `services/infra/new-readme.md`).

**Layer order matters:**
1. Ingestion — file type routing, text extraction
2. OCR — PaddleOCR (bboxes) + GLM-OCR (text), mode from `OCR_ENGINE` env
3. Extraction — structured data from OCR text (labs, meds, vitals, diagnoses)
4. Canonical — map extracted names to standardized terminology (embedding + LLM)
5. Targeted Vision — per-page vision for unmapped/tier-3 labs only (zero cost for clean docs)
6. Normalization — unit conversion (mg/dL → mmol/L etc.) using reference tables
7. Embedding — 768-dim vectors for RAG search

## Voice Agent (Dual Mode)

**Set via `VOICE_MODE` env var:**

| Mode | Stack | Cost | Latency |
|------|-------|------|---------|
| `realtime` | Gemini speech-to-speech (direct to Google) | ~$0.35/min | Low |
| `pipeline` | Qwen3-ASR → LiteLLM → GeminiTTS | ~$0.04/min | Higher |

Agent file: `app/agent/voice_agent.py`
- 13 health tools (same as text chat) as `@function_tool` methods
- Per-turn credit deduction in `on_user_turn_completed()`
- Session time limit from `max_duration_seconds` metadata
- Auto-disconnect on credit exhaustion or timeout

**Running:** `cd services/ai-v3 && python run_agent.py dev`

## Config (app/config.py)

All settings via Pydantic `BaseSettings` reading from `.env`:

| Group | Key Vars |
|-------|----------|
| Supabase | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` |
| LiteLLM | `LITELLM_URL`, `LITELLM_API_KEY` |
| Models | `MODEL_GEMINI_FLASH`, `MODEL_GEMINI_FLASH_LITE`, `MODEL_EMBEDDING` |
| OCR | `OCR_ENGINE` (dual/paddle_only/glm_only), `PADDLEOCR_LANG`, `PADDLEOCR_USE_GPU` |
| Voice | `VOICE_MODE`, `GOOGLE_API_KEY`, `LIVEKIT_URL/KEY/SECRET` |
| Worker | `WORKER_POLL_INTERVAL_SECONDS`, `WORKER_MAX_CONCURRENT_JOBS` |
| Prefect | `PREFECT_API_URL` |

## Startup Order

```
1. Supabase (pnpm db:start)
2. Docker infra (docker compose up -d) — LiteLLM, Redis, Prefect, LiveKit, Qwen3-ASR
3. ai-v3 API (uvicorn app.main:app --port 8000)
4. Worker (python -m app.worker)
5. Voice agent (python run_agent.py dev)
6. Next.js (pnpm dev)
```

## Cross-References

- `services/infra/new-readme.md` — Docker services, LiteLLM config, model aliases
- `supabase/new-readme.md` — SQL functions called by pipeline (save_extraction_results, deduct_ai_credits)
- `apps/web/lib/new-readme.md` — Next.js actions that call these API endpoints
