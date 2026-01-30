# Supabase Migrations

This directory contains all database migrations for Halaty using a **dual-layer architecture** for portability.

## Architecture

```
supabase/
├── config.toml           # Supabase local configuration
├── seed.sql              # Development seed data
├── README.md             # This file
└── migrations/           # All SQL migrations (flat structure)
    ├── 20260130000001_extensions.sql      # Core: Extensions
    ├── 20260130000002_enums.sql           # Core: Enum types
    ├── ...
    ├── 20260130000016_triggers.sql        # Core: Triggers
    ├── 20260130001001_rls_enable.sql      # Overlay: RLS setup
    ├── ...
    └── 20260130001011_functions_supabase.sql  # Overlay: Supabase functions
```

### Core Layer (000001-000999)

**Purpose**: Portable PostgreSQL that works on any provider (Supabase, Neon, RDS, self-hosted)

**Rules**:
- NO `auth.` schema references
- NO Row Level Security (RLS)
- NO Supabase Storage references
- Standard PostgreSQL 17+ syntax only
- Uses `external_auth_id` column to link to auth providers

**Files**: `*000001_*.sql` through `*000016_*.sql`

### Supabase Overlay (001001-001999)

**Purpose**: Supabase-specific features that enable security and storage

**Includes**:
- RLS policies using `auth.uid()`
- Storage bucket creation and policies
- Auth hooks for user creation
- Supabase-specific functions

**Files**: `*001001_*.sql` through `*001011_*.sql`

## Naming Conventions

Migrations use timestamp format: `YYYYMMDDNNNNNN_name.sql`

| Layer | Number Range | Example |
|-------|--------------|---------|
| Core | 000001-000999 | `20260130000005_documents.sql` |
| Overlay | 001001-001999 | `20260130001004_rls_records.sql` |

This ensures core migrations always run before overlay migrations.

## Commands

```bash
# Start local Supabase (first time downloads Docker images)
pnpm db:start

# Stop local Supabase
pnpm db:stop

# Reset database (drops all data, re-applies migrations, runs seed.sql)
pnpm db:reset

# Generate TypeScript types from schema
pnpm db:generate

# View Supabase status and connection info
pnpm db:status
```

### Expected Output

**`pnpm db:start`**:
```
Started supabase local development setup.

         API URL: http://127.0.0.1:54321
          DB URL: postgresql://postgres:postgres@127.0.0.1:54322/postgres
      Studio URL: http://127.0.0.1:54323
    Inbucket URL: http://127.0.0.1:54324
```

**`pnpm db:reset`**:
```
Resetting local database...
Applying migration 20260130000001_extensions.sql...
...
Applying migration 20260130001011_functions_supabase.sql...
Seeding data from supabase/seed.sql...
Finished supabase db reset.
```

**`pnpm db:generate`**:
```
Generated types to packages/supabase/src/types/database.ts
```

## Adding New Tables/Columns

### 1. Create a Migration File

Use a timestamp format with appropriate number range:

```bash
# Create new core migration (use 000017+)
touch supabase/migrations/20260201000017_new_feature.sql

# Create new overlay migration (use 001012+ for RLS)
touch supabase/migrations/20260201001012_rls_new_feature.sql
```

### 2. Write the Migration

**Core migration** (`*000017_new_feature.sql`):
```sql
-- Migration: new_feature
-- Purpose: Add new feature table
-- Layer: Core (Portable PostgreSQL)

CREATE TABLE new_feature (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_new_feature_user_id ON new_feature(user_id);

-- Add updated_at trigger
CREATE TRIGGER update_new_feature_updated_at
    BEFORE UPDATE ON new_feature
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
```

**Overlay migration** (`*001012_rls_new_feature.sql`):
```sql
-- Migration: rls_new_feature
-- Purpose: RLS policies for new_feature
-- Layer: Supabase Overlay

ALTER TABLE new_feature ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own new_feature"
    ON new_feature FOR SELECT
    USING (auth_is_user(user_id));

-- ... other policies
```

### 3. Apply and Generate Types

```bash
# Reset to apply new migrations
pnpm db:reset

# Generate updated TypeScript types
pnpm db:generate
```

## Troubleshooting

### Migration Failed

```bash
# Check Supabase logs for error details
cd supabase && supabase db reset --debug

# Fix the migration file, then reset
pnpm db:reset
```

### Types Not Generating

```bash
# Ensure Supabase is running
pnpm db:status

# Test database connection
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -c "SELECT 1"

# Retry generation
pnpm db:generate
```

### Port Already in Use

```bash
# Stop any existing Supabase instance
supabase stop

# Or kill processes on Supabase ports
lsof -i :54321 | grep LISTEN | awk '{print $2}' | xargs kill
```

### Docker Issues

```bash
# Ensure Docker Desktop is running
docker ps

# If Docker is stuck, restart Docker Desktop
# Then retry: pnpm db:start
```

## Schema Verification

Run these queries in Supabase Studio (http://127.0.0.1:54323) to verify the schema:

```sql
-- Count all tables
SELECT count(*) FROM information_schema.tables
WHERE table_schema = 'public';
-- Expected: 20

-- List all tables
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

-- Verify RLS is enabled
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public';

-- Check foreign key relationships
SELECT
    tc.table_name,
    kcu.column_name,
    ccu.table_name AS foreign_table_name,
    ccu.column_name AS foreign_column_name
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
WHERE tc.constraint_type = 'FOREIGN KEY'
ORDER BY tc.table_name;
```

## For PRD-2 (Backend)

When starting PRD-2 development:

1. **Run migrations** with `pnpm db:reset` to ensure schema is up-to-date
2. **Generate types** with `pnpm db:generate` to get TypeScript definitions
3. **Import types** from `@workspace/supabase/types`:
   ```typescript
   import type { Database } from '@workspace/supabase/types';
   type User = Database['public']['Tables']['users']['Row'];
   ```
4. **Use clients** from `@workspace/supabase`:
   ```typescript
   import { createBrowserClient } from '@workspace/supabase/client';
   import { createServerClient } from '@workspace/supabase/server';
   ```
5. **Refer to data-model.md** in `specs/001-foundation-database/` for entity definitions
