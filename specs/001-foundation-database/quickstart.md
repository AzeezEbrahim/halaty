# Quickstart: Local Development Setup

**Feature**: 001-foundation-database | **Date**: 2026-01-30
**Time to complete**: ~15 minutes (per SC-001)

## Prerequisites

Before starting, ensure you have:

- [ ] **Node.js 20+** - Check: `node --version`
- [ ] **pnpm 10+** - Check: `pnpm --version` (Install: `npm install -g pnpm`)
- [ ] **Docker Desktop** - Running (required for Supabase local)
- [ ] **Supabase CLI 1.x** - Check: `supabase --version` (Install: `brew install supabase/tap/supabase`)

---

## Step 1: Clone and Install Dependencies

```bash
# Clone the repository
git clone <repository-url> halaty
cd halaty

# Install all dependencies
pnpm install
```

**Expected output**: Packages installed with no errors.

---

## Step 2: Configure Environment Variables

```bash
# Copy environment template
cp .env.example .env

# For web app
cp apps/web/.env.local.example apps/web/.env.local
```

### Root `.env` Configuration

Open `.env` and fill in values. For local development, use these defaults:

```bash
# Supabase (Local Development - from `supabase status`)
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres

# AI Services (get from https://platform.openai.com/api-keys)
OPENAI_API_KEY=sk-your-key-here

# Payments (get from https://polar.sh/dashboard)
POLAR_API_KEY=your-polar-api-key
POLAR_WEBHOOK_SECRET=your-webhook-secret

# App Configuration
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

**Note**: The Supabase keys above are demo keys from `supabase start`. They work for local development only.

---

## Step 3: Start Supabase Local Environment

```bash
# Start Supabase (first time takes ~2 minutes to download images)
pnpm db:start
```

**Expected output**:
```
Started supabase local development setup.

         API URL: http://127.0.0.1:54321
          DB URL: postgresql://postgres:postgres@127.0.0.1:54322/postgres
      Studio URL: http://127.0.0.1:54323
    Inbucket URL: http://127.0.0.1:54324
```

### Verify Supabase is Running

```bash
supabase status
```

**Expected output**: JSON with all service URLs and keys.

---

## Step 4: Apply Database Migrations

```bash
# Reset database and apply all migrations
pnpm db:reset
```

**Expected output**:
```
Resetting database...
Applying migration 00001_extensions.sql...
Applying migration 00002_enums.sql...
...
Applying migration 01011_functions_supabase.sql...
Seeding database...
Database reset complete.
```

### Verify Tables Created

1. Open Supabase Studio: http://127.0.0.1:54323
2. Go to **Table Editor** in the sidebar
3. You should see all tables: users, profiles, documents, imaging_studies, etc.

---

## Step 5: Generate TypeScript Types

```bash
# Generate types from database schema
pnpm db:generate
```

**Expected output**: Types written to `packages/supabase/src/types/database.ts`

### Verify Types Generated

```bash
# Check the generated file exists and has content
head -50 packages/supabase/src/types/database.ts
```

---

## Step 6: Verify Build Works

```bash
# Build all packages
pnpm build
```

**Expected output**: All packages build without type errors.

---

## Step 7: Start Development Server

```bash
# Start the web app
pnpm dev
```

**Expected output**:
```
▲ Next.js 16.x
   - Local:        http://localhost:3000
   - Environments: .env.local
```

Open http://localhost:3000 in your browser.

---

## Quick Reference Commands

| Command | Description |
|---------|-------------|
| `pnpm db:start` | Start Supabase local environment |
| `pnpm db:stop` | Stop Supabase local environment |
| `pnpm db:reset` | Reset database and re-apply migrations |
| `pnpm db:generate` | Generate TypeScript types from schema |
| `pnpm dev` | Start development server |
| `pnpm build` | Build all packages |
| `pnpm lint` | Run linting |

---

## Troubleshooting

### Docker not running

**Error**: `Cannot connect to Docker daemon`

**Fix**: Start Docker Desktop and wait for it to fully load.

### Port already in use

**Error**: `Port 54321 is already in use`

**Fix**:
```bash
# Stop any existing Supabase instance
supabase stop

# Or kill the process using the port
lsof -i :54321 | grep LISTEN | awk '{print $2}' | xargs kill
```

### Migration failed

**Error**: `Migration failed at 00005_documents.sql`

**Fix**:
```bash
# Check the error in Supabase logs
supabase db logs

# Fix the migration file, then reset
pnpm db:reset
```

### Types not generating

**Error**: `Error generating types`

**Fix**:
```bash
# Ensure Supabase is running
supabase status

# Check database connection
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -c "SELECT 1"

# Retry
pnpm db:generate
```

### Build fails with type errors

**Error**: `Type 'X' is not assignable to type 'Y'`

**Fix**:
```bash
# Regenerate types after migration changes
pnpm db:generate

# Rebuild
pnpm build
```

---

## Verification Checklist

After completing setup, verify:

- [ ] Supabase Studio accessible at http://127.0.0.1:54323
- [ ] All 20+ tables visible in Table Editor
- [ ] Storage buckets visible: avatars, documents, imaging, medications, thumbnails
- [ ] `packages/supabase/src/types/database.ts` generated with content
- [ ] `pnpm build` completes without errors
- [ ] Web app loads at http://localhost:3000

---

## Next Steps

Once local development is working:

1. **Sign up** - Create a test account via the app
2. **Verify auth hook** - Check users and profiles tables have records
3. **Test storage** - Upload a test file (if UI exists)
4. **Review migrations** - Study the migration files to understand the schema

For PRD-2 (Backend) development, see:
- `packages/supabase/README.md` - Client usage and migration workflow
- `packages/types/README.md` - Type definitions and validation schemas
- `supabase/migrations/README.md` - Migration architecture details
