# services/infra — AI Infrastructure (Docker Services)

> Docker Compose orchestration for LiteLLM, Redis, Ollama, Prefect, LiveKit, and Qwen3-ASR.

## IMPORTANT — Read Before Changing Anything

- **Images are pinned by sha256 digest** — don't change to `latest`. To upgrade: pull new image, get digest with `docker inspect --format='{{index .RepoDigests 0}}'`, update here.
- **All services use `network_mode: host`** — they bind directly to localhost ports. No Docker networking.
- **Read `config.yaml` before changing LLM routing** — model aliases, fallbacks, and cache settings are there.
- **Separate databases** — LiteLLM uses `litellm` DB, Prefect uses `prefect` DB. Neither touches the Halaty `postgres` DB.
- **The existing `README.md` in this directory has full docs** — this file supplements it with recent additions.

## Services

| Service | Port | Image | Purpose |
|---------|------|-------|---------|
| **LiteLLM** | 4000 | `berriai/litellm-database` | LLM gateway — routing, fallbacks, cost tracking |
| **Redis** | 6379 | `redis:7-alpine` | Embedding cache only (not health data) |
| **Ollama** | 11434 | `ollama/ollama` | Local GLM-OCR model (if using dual OCR) |
| **Prefect** | 4200 | `prefecthq/prefect` | Pipeline orchestration dashboard |
| **LiveKit** | 7880 | `livekit/livekit-server` | WebRTC transport for voice chat |
| **Qwen3-ASR** | 8001 | `qwenllm/qwen3-asr` | Self-hosted STT (Arabic + English, 30 langs) |

## LiteLLM Model Aliases (config.yaml)

| Alias | Provider Model | Used For |
|-------|---------------|----------|
| `gemini-flash` | `gemini/gemini-3.1-flash-lite-preview` | Extraction, canonical, normalization, chat, vision |
| `gemini-flash-lite` | `gemini/gemini-3.1-flash-lite-preview` | Prefill, simple tasks |
| `gemini-embedding` | `gemini/gemini-embedding-2-preview` | Canonical mapping, RAG, document chunks |
| `gemini-realtime` | `gemini/gemini-2.5-flash-native-audio-preview-12-2025` | Voice chat (realtime mode) |
| `glm-ocr-local` | `ollama_chat/glm-ocr` | Primary OCR (local Ollama) |
| `glm-ocr-cloud` | `openai/glm-ocr` (Zhipu) | OCR fallback |
| `qwen-asr-local` | `openai/Qwen/Qwen3-ASR-0.6B` | Speech-to-text (audio_transcription mode) |

**Fallback chain:** `gemini-flash` → `glm-ocr-cloud`, `glm-ocr-local` → `glm-ocr-cloud` → `gemini-flash`

## Qwen3-ASR Configuration

Runs via vLLM with memory-constrained settings for 12GB GPU:
```
--gpu-memory-utilization 0.6    # Use 60% of GPU (share with PaddleOCR)
--max-num-seqs 4                # Max 4 concurrent requests
--max-model-len 4096            # STT doesn't need 65K context
--enforce-eager                 # No CUDA graphs (saves ~2GB VRAM)
```

**Known issue:** LiteLLM sends `response_format: verbose_json` to STT which Qwen3-ASR rejects. Voice agent routes STT directly to `:8001` bypassing LiteLLM.

## Env Vars (`.env` in this directory)

| Var | Purpose |
|-----|---------|
| `LITELLM_MASTER_KEY` | Dashboard auth + API key |
| `LITELLM_SALT_KEY` | Encryption salt |
| `DATABASE_URL` | LiteLLM's PostgreSQL (separate `litellm` database) |
| `REDIS_HOST`, `REDIS_PORT` | Embedding cache |
| `GEMINI_API_KEY` | Google Gemini API |
| `GLM_API_KEY`, `GLM_BASE_URL` | Zhipu OCR fallback |
| `OLLAMA_BASE_URL` | Ollama server |

## First-Time Setup

```bash
# 1. Create separate databases
docker exec supabase_db_halaty psql -U postgres -c "CREATE DATABASE litellm;"
docker exec supabase_db_halaty psql -U postgres -c "CREATE DATABASE prefect;"

# 2. Copy env
cp .env.example .env  # Then fill in API keys

# 3. Start everything
docker compose up -d
```

## Cross-References

- `services/ai-v3/new-readme.md` — the Python service that calls LiteLLM
- `apps/web/app/api/new-readme.md` — Next.js routes that call LiteLLM for chat
- `README.md` (this directory) — full LiteLLM docs, cloud deployment, production checklist
