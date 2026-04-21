# Halaty

Personal health records SaaS platform. Store medical documents, lab results, medications, vital signs, and imaging studies. AI-powered document extraction, family profiles, case studies for sharing with doctors, and an AI chat assistant.

## Quick Start

```bash
# 1. Install dependencies
pnpm install

# 2. Start Supabase (requires Docker)
pnpm db:start

# 3. Apply database schema + seed
pnpm db:build && pnpm db:reset

# 4. Start AI infrastructure (Ollama + LiteLLM + Redis + Prefect)
cd services/infra && docker compose up -d
# First run auto-pulls GLM-OCR model (~4GB). Requires NVIDIA GPU.
# CPU-only: remove deploy.resources block from docker-compose.yml

# 5. Start AI service
cd services/ai-v3 && uvicorn app.main:app --port 8000

# 6. Start worker (processes extraction jobs)
cd services/ai-v3 && python -m app.worker

# 7. Start Next.js dev server
pnpm dev
```

## Architecture

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌─────────────────┐
│  Next.js     │────▶│  ai-v3       │────▶│  LiteLLM     │────▶│  Gemini / Zhipu  │
│  :3000       │     │  :8000       │     │  :4000       │     │  Ollama :11434   │
└──────────────┘     └──────┬───────┘     └──────────────┘     └─────────────────┘
                            │
                            ├────▶ PaddleOCR (local Python, no API)
                            └────▶ Supabase :54321 (PostgreSQL, Auth, Storage)
```

**All 16 AI calls** route through LiteLLM — including Ollama (via `ollama_chat/` provider).

## Project Structure

```
apps/web/                     # Next.js 16 (App Router) — dashboard, auth, sharing
packages/
├── ui/                       # shadcn/ui component library
├── supabase/                 # Supabase clients + generated types
└── types/                    # Shared TypeScript types + Zod schemas
services/
├── ai-v3/                    # AI service — OCR, extraction pipeline, embeddings, chat
└── infra/                    # AI infrastructure — LiteLLM, Ollama, Redis, Prefect
supabase/                     # Database schemas (source of truth)
```

## Tech Stack

- **Frontend**: Next.js 16, React 19, Tailwind CSS, shadcn/ui
- **Backend**: FastAPI (Python), Supabase (PostgreSQL, Auth, Storage)
- **AI**: LiteLLM proxy → Gemini, Zhipu, Ollama; PaddleOCR v5 (local)
- **Infra**: Turborepo, pnpm workspaces, Docker

## Documentation

- **[CLAUDE.md](./CLAUDE.md)** — Development guide, patterns, commands
- **[supabase/README.md](./supabase/README.md)** — Database schema architecture
- **[services/infra/README.md](./services/infra/README.md)** — AI infrastructure (LiteLLM, Ollama, Redis, Prefect)

## Adding UI Components

```bash
pnpm dlx shadcn@latest add button -c apps/web
```

Components are placed in `packages/ui/src/components` and imported as:

```tsx
import { Button } from "@workspace/ui/components/button"
```
