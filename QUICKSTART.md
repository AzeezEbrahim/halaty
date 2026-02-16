# Halaty Quickstart Guide

Get your local development environment running in under 15 minutes.

## Prerequisites

Before starting, ensure you have installed:

- [ ] **Node.js 20+** - Check: `node --version`
- [ ] **pnpm 10+** - Check: `pnpm --version` (Install: `npm install -g pnpm`)
- [ ] **Docker** - Must be running (Docker Desktop on macOS, Docker Engine/Desktop on Ubuntu)

## Setup Steps

### 1. Clone and Install

```bash
git clone <repository-url> halaty
cd halaty
pnpm install
```

### 2. Configure Environment

```bash
# Supabase CLI environment (root)
cp .env.example .env

# Web app environment
cp apps/web/.env.local.example apps/web/.env.local
```

Set values in `.env` as needed for Supabase Auth providers and optional Studio AI.
The defaults in `apps/web/.env.local` work for local Supabase.

### 3. Start Supabase

```bash
pnpm db:start
```

First run downloads Docker images (~2 minutes). Expected output:
```
Started supabase local development setup.

         API URL: http://127.0.0.1:54321
          DB URL: postgresql://postgres:postgres@127.0.0.1:54322/postgres
      Studio URL: http://127.0.0.1:54323
```

### 4. Apply Migrations

```bash
pnpm db:reset
```

This creates all database tables, enables RLS, and runs seed data.

### 5. Generate Types

```bash
pnpm db:generate
```

Creates TypeScript types in `packages/supabase/src/types/database.ts`.

### 6. Build Packages

```bash
pnpm build
```

Verify all packages compile without errors.

### 7. Start Development

```bash
pnpm dev
```

Open http://localhost:3000 in your browser.

## Verification Checklist

After setup, verify:

- [ ] Supabase Studio accessible at http://127.0.0.1:54323
- [ ] All 20 tables visible in Table Editor
- [ ] Storage buckets visible: avatars, documents, imaging, medications, thumbnails
- [ ] `packages/supabase/src/types/database.ts` exists with content
- [ ] `pnpm build` completes without errors
- [ ] Web app loads at http://localhost:3000

## Command Reference

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start development server |
| `pnpm build` | Build all packages |
| `pnpm lint` | Run linting |
| `pnpm db:start` | Start Supabase local |
| `pnpm db:stop` | Stop Supabase local |
| `pnpm db:reset` | Reset database (re-apply migrations) |
| `pnpm db:generate` | Generate TypeScript types |
| `pnpm db:status` | Show Supabase status |

## Troubleshooting

### Docker not running

**Error**: `Cannot connect to Docker daemon`

**Fix**: Start Docker Desktop (macOS) or start Docker service/Desktop on Ubuntu, then retry.

### Port already in use

**Error**: `Port 54321 is already in use`

**Fix**:
```bash
pnpm db:stop
# Or kill the process:
lsof -i :54321 | grep LISTEN | awk '{print $2}' | xargs kill
```

### Migration failed

**Fix**:
```bash
pnpm dlx supabase@2 db reset --debug  # Check detailed SQL errors
# Fix the issue, then:
pnpm db:reset
```

### Types not generating

**Fix**:
```bash
pnpm db:status    # Ensure Supabase is running
pnpm db:generate  # Retry
```

### Docker permission denied on Ubuntu

**Error**: `permission denied while trying to connect to the Docker daemon socket`

**Fix**:
```bash
sudo usermod -aG docker $USER
# Log out and log back in (or reboot), then verify:
id -nG | tr ' ' '\n' | grep docker
docker ps
```

### macOS/Ubuntu CLI differences

This repo avoids global Supabase CLI installation by using `pnpm db:*` scripts that call `pnpm dlx supabase@2`.
Use those scripts on both macOS and Ubuntu for consistent behavior.

### Build fails with type errors

**Fix**:
```bash
pnpm db:generate  # Regenerate types
pnpm build        # Rebuild
```

## Project Structure

```
halaty/
├── apps/
│   └── web/                    # Next.js web app
├── packages/
│   ├── supabase/               # Supabase clients & types
│   ├── types/                  # Shared TypeScript types
│   ├── ui/                     # shadcn/ui components
│   ├── eslint-config/          # ESLint configuration
│   └── typescript-config/      # TypeScript configs
├── supabase/
│   ├── migrations/             # All SQL migrations (YYYYMMDD format)
│   ├── seed.sql                # Dev seed data
│   └── config.toml             # Supabase config
└── specs/                      # Feature specifications
```

## Next Steps

1. **Sign up** - Create a test account in the app
2. **Explore Studio** - Browse tables at http://127.0.0.1:54323
3. **Read the docs**:
   - `supabase/README.md` - Migration workflow
   - `packages/supabase/README.md` - Client usage
   - `packages/types/README.md` - Type definitions

## Need Help?

- Check `supabase/README.md` for database documentation
- Run `pnpm dlx supabase@2 db reset --debug` for migration errors
- Ensure Docker is running and healthy
