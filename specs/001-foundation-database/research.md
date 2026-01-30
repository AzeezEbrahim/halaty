# Research: Foundation & Complete Database Design

**Feature**: 001-foundation-database | **Date**: 2026-01-30

## Overview

This document consolidates research findings for implementing PRD-1 Foundation & Database. All NEEDS CLARIFICATION items from the Technical Context have been resolved through best practices research.

---

## 1. Supabase Migration Workflow

### Decision
Use versioned SQL migrations in `supabase/migrations/` with sequential numbering. Apply migrations via `pnpm db:reset` locally. Never manually edit schema outside migrations.

### Rationale
Migrations are the source of truth for schema. Version control ensures reproducibility and disaster recovery. Sequential numbering prevents naming conflicts.

### Key Commands

```bash
# Start local Supabase environment
pnpm db:start

# Reset entire local database (clears data, replays all migrations)
pnpm db:reset

# Generate TypeScript types from schema
pnpm db:generate

# Create new migration
supabase migration new add_new_table

# View schema in Supabase Studio
open http://127.0.0.1:54323
```

### Alternatives Considered
- Prisma migrations: Rejected because we're using Supabase directly, adds unnecessary abstraction
- Manual schema changes: Rejected because it's not reproducible or version-controlled

---

## 2. Dual-Layer Migration Architecture

### Decision
Split migrations into two folders:
1. **`supabase/migrations/core/`** - Pure PostgreSQL (portable to any Postgres provider)
2. **`supabase/migrations/supabase-overlay/`** - Supabase-specific (RLS, storage, auth hooks)

### Rationale
Prevents vendor lock-in. Core migrations work on Neon, RDS, Railway, or self-hosted Postgres. Overlay can be swapped for other auth/storage providers. Supports future migration to Saudi cloud per overview document.

### Key Patterns

**Core Layer Rules:**
- NO `auth.` schema references - use `external_auth_id` column instead
- NO RLS - that's authorization, handled by overlay
- NO Supabase Storage - use generic `file_path` columns
- Standard PostgreSQL 17+ syntax only

**Overlay Layer Rules:**
- RLS policies using `auth.uid()` to map to `users.external_auth_id`
- Storage bucket creation and access policies
- Auth trigger: `on_auth_user_created` for automatic user/profile setup
- Supabase-specific functions using `auth.jwt()`

**File Naming Convention:**
```
core/00001_extensions.sql       → core/00016_triggers.sql
supabase-overlay/01001_rls.sql  → supabase-overlay/01011_functions.sql
```

### Alternatives Considered
- Single folder for all migrations: Rejected because it couples portable schema to Supabase
- Separate databases: Rejected because it's over-engineering for a solo project

---

## 3. Row Level Security (RLS) Policies

### Decision
Enable RLS on ALL tables immediately. Use simple policies that match `auth.uid()` against `external_auth_id`. Avoid complex joins in policies; use indexes on policy columns.

### Rationale
RLS enforces authorization at database layer, preventing accidental data leaks. Database-layer filtering is faster than application filtering. Matches Constitution Principle III (Thorough Implementation).

### Key Patterns

```sql
-- Pattern 1: User isolation (only user sees own data)
CREATE POLICY "Users can view own record" ON users
  FOR SELECT USING (external_auth_id = auth.uid());

-- Pattern 2: Profile access (user sees their profiles)
CREATE POLICY "Users can view own profiles" ON profiles
  FOR SELECT USING (
    user_id IN (SELECT id FROM users WHERE external_auth_id = auth.uid())
  );

-- Pattern 3: Record access through profile chain
CREATE POLICY "Users can view own documents" ON documents
  FOR SELECT USING (
    profile_id IN (
      SELECT id FROM profiles
      WHERE user_id IN (SELECT id FROM users WHERE external_auth_id = auth.uid())
    )
  );

-- IMPORTANT: Always add indexes on policy columns
CREATE INDEX idx_users_external_auth_id ON users(external_auth_id);
CREATE INDEX idx_profiles_user_id ON profiles(user_id);
CREATE INDEX idx_documents_profile_id ON documents(profile_id);
```

### Alternatives Considered
- Application-layer only authorization: Rejected because it's less secure and requires more code
- Complex RLS with multiple joins: Rejected because it's slow; use simpler policies

---

## 4. Storage Bucket Configuration

### Decision
Create separate private buckets per data type. Use RLS policies on `storage.objects` table with ownership-based access via path structure `{user_id}/{profile_id}/{document_id}`.

### Rationale
Private-by-default is secure. Path-based policies using `storage.foldername()` are efficient. Separate buckets allow different size limits per content type.

### Configuration

| Bucket | Public | Max Size | Allowed Types |
|--------|--------|----------|---------------|
| avatars | Yes | 5MB | image/* |
| documents | No | 50MB | pdf, jpg, png |
| imaging | No | 500MB | application/dicom |
| medications | No | 10MB | image/* |
| thumbnails | No | 1MB | image/* |

### Path Patterns
```
avatars/{user_id}/{profile_id}/avatar.{ext}
documents/{user_id}/{profile_id}/{document_id}.{ext}
imaging/{user_id}/{profile_id}/{study_id}/series_{n}/instance_{n}.dcm
medications/{user_id}/{profile_id}/{med_id}.{ext}
thumbnails/{user_id}/{profile_id}/{source_id}_thumb.{ext}
```

### Alternatives Considered
- Single bucket with folder structure: Rejected because different content types need different size limits
- S3 direct upload: Rejected because Supabase Storage integrates with auth; simpler

---

## 5. Auth Hooks for User Creation

### Decision
Use `on_auth_user_created` trigger (AFTER INSERT on auth.users) to automatically create user record and default owner profile. Use `SECURITY DEFINER` with error handling.

### Rationale
Trigger runs AFTER auth.users record exists, so we can safely create dependent records. Atomic creation ensures user and profile stay in sync. Error handling logs failures without blocking auth.

### Key Pattern

```sql
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER SECURITY DEFINER SET search_path = public
LANGUAGE plpgsql AS $$
DECLARE
  new_user_id UUID;
BEGIN
  -- Create user record
  INSERT INTO public.users (external_auth_id, email, preferred_language, preferred_theme, status)
  VALUES (new.id, new.email, 'en', 'dark', 'active')
  RETURNING id INTO new_user_id;

  -- Create default owner profile
  INSERT INTO public.profiles (user_id, profile_type, relationship, first_name, display_order)
  VALUES (new_user_id, 'owner', 'self', SPLIT_PART(new.email, '@', 1), 1);

  -- Set active profile
  UPDATE public.users SET active_profile_id = (
    SELECT id FROM public.profiles WHERE user_id = new_user_id LIMIT 1
  ) WHERE id = new_user_id;

  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

### Alternatives Considered
- Before User Created hook: Rejected because auth.users record doesn't exist yet
- Application-layer creation: Rejected because it's not atomic; race conditions possible

---

## 6. Turborepo Package Configuration

### Decision
Use `@workspace/` namespace prefix for internal packages. Follow existing patterns from `packages/ui`. Use `workspace:*` protocol for internal dependencies. Create barrel exports via `index.ts`.

### Rationale
Namespace prevents conflicts with npm packages. Workspace protocol ensures local resolution. Barrel exports create clean public API and improve tree-shaking.

### Package Structure

**packages/supabase/package.json:**
```json
{
  "name": "@workspace/supabase",
  "version": "0.0.0",
  "type": "module",
  "private": true,
  "dependencies": {
    "@supabase/supabase-js": "^2.x",
    "@supabase/ssr": "^0.x"
  },
  "devDependencies": {
    "@workspace/typescript-config": "workspace:*",
    "typescript": "5.7.3"
  },
  "exports": {
    ".": "./src/index.ts",
    "./client": "./src/client.ts",
    "./server": "./src/server.ts",
    "./middleware": "./src/middleware.ts",
    "./types": "./src/types/database.ts",
    "./storage": "./src/storage/buckets.ts"
  }
}
```

**packages/types/package.json:**
```json
{
  "name": "@workspace/types",
  "version": "0.0.0",
  "type": "module",
  "private": true,
  "dependencies": {
    "zod": "^3.25.x"
  },
  "devDependencies": {
    "@workspace/supabase": "workspace:*",
    "@workspace/typescript-config": "workspace:*",
    "typescript": "5.7.3"
  },
  "exports": {
    ".": "./src/index.ts",
    "./user": "./src/user.ts",
    "./profile": "./src/profile.ts",
    "./schemas": "./src/schemas/index.ts"
  }
}
```

### tsconfig.json Pattern

```json
{
  "extends": "@workspace/typescript-config/base.json",
  "compilerOptions": {
    "baseUrl": ".",
    "declaration": true,
    "declarationMap": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

### Alternatives Considered
- No namespace prefix: Rejected because it could conflict with npm packages
- Compiled packages with dist/: Rejected because Turborepo handles resolution; simpler to export src directly

---

## 7. Type Generation from Supabase

### Decision
Use `supabase gen types typescript --local` to generate database types into `packages/supabase/src/types/database.ts`. Create wrapper types in `packages/types/` that re-export and extend generated types.

### Rationale
Auto-generation ensures types match actual schema. Wrapper types allow adding Zod schemas and custom utilities. Separation keeps generated code distinct from manual code.

### Workflow

```bash
# In root package.json
"db:generate": "supabase gen types typescript --local > packages/supabase/src/types/database.ts"

# Usage in packages/types/src/user.ts
import type { Database } from '@workspace/supabase/types';
export type User = Database['public']['Tables']['users']['Row'];
export type UserInsert = Database['public']['Tables']['users']['Insert'];
export type UserUpdate = Database['public']['Tables']['users']['Update'];
```

### turbo.json Task

```json
{
  "db:generate": {
    "cache": false,
    "outputs": ["packages/supabase/src/types/database.ts"]
  }
}
```

---

## 8. Environment Variable Configuration

### Decision
Create `.env.example` at root and `apps/web/.env.local.example`. Group variables by service with comments. Include all required variables per PRD.

### Rationale
Matches Constitution Principle IV. Clear documentation prevents onboarding friction. Placeholder format guides developers on expected values.

### Root .env.example

```bash
# Supabase (Local Development)
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres

# AI Services (required for document processing)
OPENAI_API_KEY=sk-your-key-here

# Payments (required for subscriptions)
POLAR_API_KEY=your-polar-api-key
POLAR_WEBHOOK_SECRET=your-webhook-secret

# App Configuration
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## Summary

All research questions resolved. Key decisions:

1. **Dual-layer migrations** for portability
2. **Simple RLS policies** with proper indexes
3. **Path-based storage policies** for security
4. **AFTER trigger** for auth user creation
5. **Workspace packages** following existing patterns
6. **Auto-generated types** with wrapper extensions
7. **Documented environment variables** per constitution

Ready for Phase 1: Design & Contracts.
