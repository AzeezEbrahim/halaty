# Implementation Plan: Foundation & Complete Database Design

**Branch**: `001-foundation-database` | **Date**: 2026-01-30 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-foundation-database/spec.md`

## Summary

This plan establishes the complete database foundation for Halaty, a personal health records hub. It creates the dual-layer migration architecture (portable PostgreSQL core + Supabase overlay), shared packages for Supabase clients and TypeScript types, storage bucket configuration, and comprehensive documentation for PRD-2 handoff. The approach prioritizes simplicity for a solo developer while maintaining production-readiness.

## Technical Context

**Language/Version**: TypeScript 5.7.3 (monorepo), PostgreSQL 17 (Supabase local)
**Primary Dependencies**: @supabase/supabase-js, @supabase/ssr, zod (validation)
**Storage**: Supabase (PostgreSQL 17 + Storage buckets)
**Testing**: Manual verification via Supabase Studio + type compilation checks (no test framework for PRD-1)
**Target Platform**: Node.js 20+ (monorepo), Supabase local dev
**Project Type**: Turborepo monorepo (apps + packages structure)
**Performance Goals**: N/A for foundation (setup must complete in <15 minutes per SC-001)
**Constraints**: Solo developer - keep simple, avoid over-engineering
**Scale/Scope**: 20+ database tables, 5 storage buckets, 2 new packages, comprehensive README documentation

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Real Data First | ✅ PASS | Migrations create real schema; seed.sql provides test data via fixtures, not hardcoded |
| II. Skills-Driven Development | ✅ PASS | Will use Supabase, Turborepo skills for implementation |
| III. Thorough Implementation | ✅ PASS | Complete schema with all 20+ tables, all RLS policies, all storage buckets |
| IV. Environment Configuration | ✅ PASS | `.env.example` files with all variables documented per PRD |
| V. Incremental Development | ✅ PASS | Tasks structured for atomic commits per phase |
| VI. Task Decomposition | ✅ PASS | Tasks.md will break work into small units |
| VII. Context Refresh Protocol | ✅ PASS | N/A for foundation (establishes initial context) |
| VIII. Simplicity First | ✅ PASS | Direct SQL migrations, minimal abstractions, no enterprise patterns |

**Gate Result**: PASSED - All principles satisfied. No violations requiring justification.

## Project Structure

### Documentation (this feature)

```text
specs/001-foundation-database/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output (entity definitions)
├── quickstart.md        # Phase 1 output (local dev setup)
├── contracts/           # Phase 1 output (N/A - no API endpoints in PRD-1)
└── tasks.md             # Phase 2 output (/speckit.tasks command)
```

### Source Code (repository root)

```text
# Existing structure (keep as-is)
apps/
└── web/                          # Next.js 16 + React 19 app (existing)
    ├── app/
    ├── package.json
    └── ...

packages/
├── ui/                           # shadcn/ui components (existing)
├── eslint-config/                # ESLint config (existing)
├── typescript-config/            # TS configs (existing)
├── supabase/                     # NEW: Supabase clients package
│   ├── package.json
│   ├── tsconfig.json
│   ├── README.md                 # FR-035: Migration docs + PRD-2 handoff
│   └── src/
│       ├── index.ts              # Re-exports
│       ├── client.ts             # Browser client
│       ├── server.ts             # Server client (SSR/API)
│       ├── middleware.ts         # Auth middleware helper
│       ├── types/
│       │   └── database.ts       # Auto-generated from Supabase
│       └── storage/
│           └── buckets.ts        # Bucket constants & path helpers
└── types/                        # NEW: Shared TypeScript types
    ├── package.json
    ├── tsconfig.json
    ├── README.md                 # FR-036: Type docs + PRD-2 handoff
    └── src/
        ├── index.ts              # Re-exports all types
        ├── user.ts               # User types
        ├── profile.ts            # Profile types
        ├── records.ts            # Document, Imaging types
        ├── case-study.ts         # Case study types
        ├── medication.ts         # Medication types
        ├── subscription.ts       # Subscription, credits types
        ├── notification.ts       # Notification types
        └── schemas/              # Zod validation schemas
            ├── index.ts
            ├── user.schema.ts
            ├── profile.schema.ts
            └── ...

supabase/
├── config.toml                   # (existing)
├── seed.sql                      # NEW: Development seed data
├── README.md                     # NEW: FR-037 migration architecture docs
└── migrations/
    ├── core/                     # Pure PostgreSQL - portable
    │   ├── 00001_extensions.sql
    │   ├── 00002_enums.sql
    │   ├── 00003_users.sql
    │   ├── 00004_profiles.sql
    │   ├── 00005_documents.sql
    │   ├── 00006_imaging.sql
    │   ├── 00007_health_data.sql
    │   ├── 00008_case_studies.sql
    │   ├── 00009_shares.sql
    │   ├── 00010_medications.sql
    │   ├── 00011_subscriptions.sql
    │   ├── 00012_notifications.sql
    │   ├── 00013_jobs.sql
    │   ├── 00014_audit.sql
    │   ├── 00015_functions_core.sql
    │   └── 00016_triggers.sql
    └── supabase-overlay/         # Supabase-specific
        ├── 01001_rls_enable.sql
        ├── 01002_rls_users.sql
        ├── 01003_rls_profiles.sql
        ├── 01004_rls_records.sql
        ├── 01005_rls_case_studies.sql
        ├── 01006_rls_medications.sql
        ├── 01007_rls_subscriptions.sql
        ├── 01008_storage_buckets.sql
        ├── 01009_storage_policies.sql
        ├── 01010_auth_hooks.sql
        └── 01011_functions_supabase.sql

# Root-level files
.env.example                      # NEW: Root env template
QUICKSTART.md                     # NEW: FR-038 quick-start guide
```

**Structure Decision**: Turborepo monorepo with packages for shared code. Database migrations use dual-layer architecture for portability. Two new packages (`supabase`, `types`) follow existing package patterns.

## Complexity Tracking

> No violations requiring justification. Constitution Check passed with all principles satisfied.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| N/A | N/A | N/A |

---

## Phase 0 Output: Research

**File**: [research.md](./research.md)

Research topics resolved:

1. **Supabase Migration Workflow** - Versioned SQL migrations, `pnpm db:reset` for testing
2. **Dual-Layer Architecture** - Core (portable) vs Overlay (Supabase-specific)
3. **Row Level Security** - Simple policies with `auth.uid()`, proper indexes
4. **Storage Buckets** - Path-based policies, ownership via folder structure
5. **Auth Hooks** - AFTER trigger for automatic user/profile creation
6. **Turborepo Packages** - `@workspace/` namespace, barrel exports
7. **Type Generation** - `supabase gen types` to database.ts
8. **Environment Variables** - Documented `.env.example` with all required vars

---

## Phase 1 Output: Design Artifacts

### Data Model
**File**: [data-model.md](./data-model.md)

- **20 entities** fully defined with columns, types, constraints
- **12 enums** for type safety
- **Entity relationships** documented
- **State transitions** for user status, processing status, share status, subscription status
- **Validation rules** for each entity

### Quickstart Guide
**File**: [quickstart.md](./quickstart.md)

- **7-step setup** from clone to running app
- **Command reference** for all database operations
- **Troubleshooting** section for common issues
- **Verification checklist** to confirm setup success

### API Contracts
**Directory**: [contracts/](./contracts/)

- PRD-1 has no API endpoints (foundation only)
- Contains database access patterns for PRD-2 reference
- Documents primary queries and storage operations

### Agent Context
**File**: [CLAUDE.md](../../CLAUDE.md)

- Updated with project technologies
- Project structure documented
- Constitution principles summarized
- Commands reference included

---

## Post-Design Constitution Check

*Re-evaluation after Phase 1 design completion*

| Principle | Status | Post-Design Notes |
|-----------|--------|-------------------|
| I. Real Data First | ✅ PASS | Data model uses real types, seed.sql will create test fixtures |
| II. Skills-Driven Development | ✅ PASS | Research incorporated Supabase and Turborepo best practices |
| III. Thorough Implementation | ✅ PASS | All 20 entities defined, all relationships documented |
| IV. Environment Configuration | ✅ PASS | `.env.example` template fully documented in research |
| V. Incremental Development | ✅ PASS | Tasks can be structured for atomic commits |
| VI. Task Decomposition | ✅ PASS | Ready for `/speckit.tasks` to generate task list |
| VII. Context Refresh Protocol | ✅ PASS | CLAUDE.md updated with project context |
| VIII. Simplicity First | ✅ PASS | Direct SQL, no ORM, no complex abstractions |

**Post-Design Gate Result**: PASSED - Ready for `/speckit.tasks`

---

## Next Steps

1. Run `/speckit.tasks` to generate implementation task list
2. Run `/speckit.analyze` to validate cross-artifact consistency
3. Begin implementation following tasks.md

---

## Implementation Notes

### Key Technical Decisions

1. **Dual-layer migrations** - Enables future migration to Saudi cloud per overview doc
2. **`external_auth_id` pattern** - Decouples from Supabase auth, makes auth provider swappable
3. **Path-based storage policies** - `{user_id}/{profile_id}/{doc_id}` enables RLS on storage
4. **Barrel exports** - Clean package API via index.ts re-exports
5. **No test framework** - Manual verification via Supabase Studio (PRD-1 scope)

### Migration Execution Order

```
1. core/00001_extensions.sql → core/00016_triggers.sql
2. supabase-overlay/01001_rls_enable.sql → supabase-overlay/01011_functions_supabase.sql
```

### Storage Bucket Summary

| Bucket | Public | Max Size | Path Pattern |
|--------|--------|----------|--------------|
| avatars | Yes | 5MB | `{user_id}/{profile_id}/avatar.{ext}` |
| documents | No | 50MB | `{user_id}/{profile_id}/{doc_id}.{ext}` |
| imaging | No | 500MB | `{user_id}/{profile_id}/{study_id}/...` |
| medications | No | 10MB | `{user_id}/{profile_id}/{med_id}.{ext}` |
| thumbnails | No | 1MB | `{user_id}/{profile_id}/{source_id}_thumb.{ext}` |
