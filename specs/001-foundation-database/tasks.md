# Tasks: Foundation & Complete Database Design

**Feature**: 001-foundation-database | **Date**: 2026-01-30
**Input**: Design documents from `/specs/001-foundation-database/`
**Prerequisites**: plan.md, spec.md, data-model.md, research.md, quickstart.md

**Tests**: Not requested for PRD-1 (manual verification via Supabase Studio per spec)

**Organization**: Tasks grouped by user story from spec.md

## Format: `[ID] [P?] [Story?] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US4)
- Setup/Foundational phases have NO story label
- Include exact file paths in descriptions

---

## Phase 1: Setup (Project Initialization)

**Purpose**: Initialize packages and configure monorepo structure

- [x] T001 Create `packages/supabase/` directory structure per plan.md
- [x] T002 Create `packages/types/` directory structure per plan.md
- [x] T003 [P] Create `packages/supabase/package.json` with @workspace/supabase name and dependencies
- [x] T004 [P] Create `packages/types/package.json` with @workspace/types name and dependencies
- [x] T005 [P] Create `packages/supabase/tsconfig.json` extending @workspace/typescript-config/base.json
- [x] T006 [P] Create `packages/types/tsconfig.json` extending @workspace/typescript-config/base.json
- [x] T007 Update root `pnpm-workspace.yaml` to include new packages (if not already included)

---

## Phase 2: Foundational (Core Migrations - Portable PostgreSQL)

**Purpose**: Create portable database schema that works on any PostgreSQL provider

**CRITICAL**: Must complete before User Stories can be implemented

### Extensions & Enums (Core Layer)

- [x] T008 Create `supabase/migrations/core/00001_extensions.sql` with uuid-ossp, pgcrypto extensions
- [x] T009 Create `supabase/migrations/core/00002_enums.sql` with all 12 enums from data-model.md

### User & Profile Tables (Core Layer)

- [x] T010 Create `supabase/migrations/core/00003_users.sql` with users table definition
- [x] T011 Create `supabase/migrations/core/00004_profiles.sql` with profiles table and owner constraint

### Health Records Tables (Core Layer)

- [x] T012 [P] Create `supabase/migrations/core/00005_documents.sql` with documents table
- [x] T013 [P] Create `supabase/migrations/core/00006_imaging.sql` with imaging_studies, imaging_series, imaging_instances tables
- [x] T014 [P] Create `supabase/migrations/core/00007_health_data.sql` with lab_results, vital_signs tables

### Case Studies & Sharing Tables (Core Layer)

- [x] T015 Create `supabase/migrations/core/00008_case_studies.sql` with case_studies, case_study_items tables
- [x] T016 Create `supabase/migrations/core/00009_shares.sql` with shares, share_access_logs tables

### Support Tables (Core Layer)

- [x] T017 [P] Create `supabase/migrations/core/00010_medications.sql` with medications table
- [x] T018 [P] Create `supabase/migrations/core/00011_subscriptions.sql` with subscriptions, ai_credits, ai_credit_transactions tables
- [x] T019 [P] Create `supabase/migrations/core/00012_notifications.sql` with notifications table
- [x] T020 [P] Create `supabase/migrations/core/00013_jobs.sql` with processing_jobs table
- [x] T021 [P] Create `supabase/migrations/core/00014_audit.sql` with audit_logs table
- [x] T022 [P] Create `supabase/migrations/core/00015_functions_core.sql` with updated_at trigger function
- [x] T023 Create `supabase/migrations/core/00016_triggers.sql` with updated_at triggers for all tables

### Supabase Overlay (RLS & Auth)

- [x] T024 Create `supabase/migrations/supabase-overlay/01001_rls_enable.sql` enabling RLS on all tables
- [x] T025 [P] Create `supabase/migrations/supabase-overlay/01002_rls_users.sql` with users table policies
- [x] T026 [P] Create `supabase/migrations/supabase-overlay/01003_rls_profiles.sql` with profiles table policies
- [x] T027 [P] Create `supabase/migrations/supabase-overlay/01004_rls_records.sql` with documents, imaging, lab_results, vital_signs policies
- [x] T028 [P] Create `supabase/migrations/supabase-overlay/01005_rls_case_studies.sql` with case_studies, case_study_items, shares policies
- [x] T029 [P] Create `supabase/migrations/supabase-overlay/01006_rls_medications.sql` with medications table policies
- [x] T030 [P] Create `supabase/migrations/supabase-overlay/01007_rls_subscriptions.sql` with subscriptions, ai_credits, notifications policies
- [x] T031 Create `supabase/migrations/supabase-overlay/01010_auth_hooks.sql` with handle_new_user trigger function

**Checkpoint**: Core schema ready - User Stories can now be implemented

---

## Phase 3: User Story 1 - Developer Project Setup (Priority: P1) MVP

**Goal**: New developer can clone repo, configure env, start DB, run migrations, generate types within 15 minutes

**Independent Test**: Have a new developer follow quickstart.md and verify they can connect to local DB and build the app

### Environment Configuration (FR-001 to FR-004)

- [x] T032 [US1] Create `.env.example` at repository root with all required environment variables grouped by service
- [x] T033 [US1] Create `apps/web/.env.local.example` with web-specific environment variables

### Database Scripts (FR-031 to FR-034)

- [x] T034 [US1] Update root `package.json` with db:start, db:stop, db:reset, db:generate scripts
- [x] T035 [US1] Update `turbo.json` with db:generate task configuration
- [x] T036 [US1] Create `supabase/seed.sql` with development seed data (test user, profile, sample records)

### Migration Directory Structure

- [x] T037 [US1] Create `supabase/migrations/core/` directory if not exists
- [x] T038 [US1] Create `supabase/migrations/supabase-overlay/` directory if not exists

### Documentation (FR-037, FR-038)

- [x] T039 [US1] Create `supabase/README.md` documenting dual-layer architecture, naming conventions, execution order, adding tables
- [x] T040 [US1] Create `QUICKSTART.md` at repository root with complete local dev setup instructions (clone to running app)

**Checkpoint**: Developer can complete local setup following QUICKSTART.md

---

## Phase 4: User Story 2 - Shared Package Consumption (Priority: P2)

**Goal**: Developers can import typed Supabase clients and domain types from centralized packages

**Independent Test**: Import types and clients in apps/web, verify compilation succeeds with zero type errors

### Supabase Package Implementation (FR-005)

- [x] T041 [P] [US2] Create `packages/supabase/src/client.ts` with browser client factory
- [x] T042 [P] [US2] Create `packages/supabase/src/server.ts` with server client factory (SSR/API)
- [x] T043 [P] [US2] Create `packages/supabase/src/middleware.ts` with auth middleware helper
- [x] T044 [US2] Create `packages/supabase/src/types/database.ts` placeholder (will be auto-generated)
- [x] T045 [US2] Create `packages/supabase/src/storage/buckets.ts` with bucket constants and path helpers
- [x] T046 [US2] Create `packages/supabase/src/index.ts` barrel export for all modules

### Types Package Implementation (FR-006, FR-008)

- [x] T047 [P] [US2] Create `packages/types/src/user.ts` with User, UserInsert, UserUpdate types from database.ts
- [x] T048 [P] [US2] Create `packages/types/src/profile.ts` with Profile types and relationships
- [x] T049 [P] [US2] Create `packages/types/src/records.ts` with Document, ImagingStudy, LabResult, VitalSign types
- [x] T050 [P] [US2] Create `packages/types/src/case-study.ts` with CaseStudy, CaseStudyItem, Share types
- [x] T051 [P] [US2] Create `packages/types/src/medication.ts` with Medication types
- [x] T052 [P] [US2] Create `packages/types/src/subscription.ts` with Subscription, AICredit, StorageUsage types
- [x] T053 [P] [US2] Create `packages/types/src/notification.ts` with Notification, ProcessingJob, AuditLog types
- [x] T054 [US2] Create `packages/types/src/index.ts` barrel export for all types

### Zod Validation Schemas (FR-008)

- [x] T055 [P] [US2] Create `packages/types/src/schemas/user.schema.ts` with user validation schemas
- [x] T056 [P] [US2] Create `packages/types/src/schemas/profile.schema.ts` with profile validation schemas
- [x] T057 [P] [US2] Create `packages/types/src/schemas/records.schema.ts` with document, imaging validation schemas
- [x] T058 [P] [US2] Create `packages/types/src/schemas/medication.schema.ts` with medication validation schemas
- [x] T059 [US2] Create `packages/types/src/schemas/index.ts` barrel export for all schemas

### Package Documentation (FR-035, FR-036, FR-039)

- [x] T060 [US2] Create `packages/supabase/README.md` with migration docs, type generation workflow, PRD-2 handoff section
- [x] T061 [US2] Create `packages/types/README.md` with type structure, usage guide, PRD-2 handoff section

**Checkpoint**: Shared packages can be imported and used with zero type errors

---

## Phase 5: User Story 3 - Database Schema Verification (Priority: P3)

**Goal**: Verify schema correctly represents health records domain with proper relationships and constraints

**Independent Test**: Run schema validation queries in Supabase Studio, attempt constraint-violating inserts

### Schema Indexes

- [x] T062 [P] [US3] Add performance indexes to users, profiles tables in appropriate core migrations
- [x] T063 [P] [US3] Add performance indexes to documents, imaging tables in appropriate core migrations
- [x] T064 [P] [US3] Add performance indexes to case_studies, shares tables in appropriate core migrations
- [x] T065 [P] [US3] Add performance indexes to notifications, audit_logs tables in appropriate core migrations

### Constraint Verification Documentation

- [x] T066 [US3] Add schema verification queries section to `supabase/README.md` for testing relationships
- [x] T067 [US3] Update `supabase/seed.sql` with constraint-testing data (valid relationships, foreign keys)

**Checkpoint**: Schema verified via Supabase Studio queries

---

## Phase 6: User Story 4 - Storage Bucket Configuration (Priority: P4)

**Goal**: Storage buckets configured with appropriate access controls and file limits

**Independent Test**: Upload test files to each bucket, verify size limits and access policies work

### Storage Bucket Creation (FR-025 to FR-030)

- [x] T068 [US4] Create `supabase/migrations/supabase-overlay/01008_storage_buckets.sql` with all 5 buckets (avatars, documents, imaging, medications, thumbnails)
- [x] T069 [US4] Create `supabase/migrations/supabase-overlay/01009_storage_policies.sql` with bucket access policies using path patterns

### Supabase Functions (Overlay)

- [x] T070 [US4] Create `supabase/migrations/supabase-overlay/01011_functions_supabase.sql` with Supabase-specific helper functions

### Storage Documentation

- [x] T071 [US4] Update `packages/supabase/src/storage/buckets.ts` with complete bucket constants, size limits, path helpers
- [x] T072 [US4] Update `packages/supabase/README.md` with storage operations documentation

**Checkpoint**: Storage buckets accept/reject files correctly based on size limits

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Final documentation, validation, and cleanup

### Documentation Completeness (FR-040)

- [x] T073 [P] Update `supabase/README.md` with command examples showing expected output
- [x] T074 [P] Update `packages/supabase/README.md` with command examples showing expected output
- [x] T075 [P] Update `packages/types/README.md` with usage examples showing imports

### Final Validation

- [x] T076 Run `pnpm db:reset` and verify all migrations apply without errors
- [x] T077 Run `pnpm db:generate` and verify types generated to `packages/supabase/src/types/database.ts`
- [x] T078 Run `pnpm build` and verify all packages compile without type errors
- [x] T079 Walk through `QUICKSTART.md` steps to validate developer experience (SC-001)
- [x] T080 Verify all 20+ tables visible in Supabase Studio (SC-002)
- [x] T081 Verify all 5 storage buckets configured in Supabase Studio (SC-005)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 - BLOCKS all user stories
- **User Story 1 (Phase 3)**: Depends on Phase 2 completion
- **User Story 2 (Phase 4)**: Depends on Phase 3 (needs db:generate script)
- **User Story 3 (Phase 5)**: Can run parallel to US2 after Phase 2
- **User Story 4 (Phase 6)**: Can run parallel to US2/US3 after Phase 2
- **Polish (Phase 7)**: Depends on all user stories being complete

### User Story Dependencies

```
Phase 1: Setup
    │
    v
Phase 2: Foundational (Core Migrations)
    │
    ├─────────────────────────────────────────────────┐
    v                         v                       v
Phase 3: US1 (P1)     Phase 5: US3 (P3)      Phase 6: US4 (P4)
    │                         │                       │
    v                         │                       │
Phase 4: US2 (P2)            │                       │
    │                         │                       │
    └─────────────────────────┴───────────────────────┘
                              │
                              v
                    Phase 7: Polish
```

### Within Each Phase

- Tasks marked [P] can run in parallel
- Core migrations must run in numbered sequence (00001 → 00016)
- Overlay migrations must run in numbered sequence (01001 → 01011)
- Barrel exports (index.ts) after all modules created

### Parallel Opportunities

**Phase 1 (Setup)**:
```
T003 packages/supabase/package.json   ─┐
T004 packages/types/package.json      ─┼─ Run in parallel
T005 packages/supabase/tsconfig.json  ─┤
T006 packages/types/tsconfig.json     ─┘
```

**Phase 2 (Foundational - Health Records)**:
```
T012 documents.sql     ─┐
T013 imaging.sql       ─┼─ Run in parallel (no FK dependencies)
T014 health_data.sql   ─┘
```

**Phase 4 (US2 - Supabase Package)**:
```
T041 client.ts      ─┐
T042 server.ts      ─┼─ Run in parallel
T043 middleware.ts  ─┘
```

**Phase 4 (US2 - Types Package)**:
```
T047 user.ts          ─┐
T048 profile.ts       ─┤
T049 records.ts       ─┼─ Run in parallel
T050 case-study.ts    ─┤
T051 medication.ts    ─┤
T052 subscription.ts  ─┤
T053 notification.ts  ─┘
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (all 27 migrations)
3. Complete Phase 3: User Story 1 (env files, scripts, quickstart)
4. **STOP and VALIDATE**: New developer can set up in <15 minutes
5. Commit: "feat(db): core migrations and developer setup"

### Incremental Delivery

1. **Foundation Ready**: Setup + Foundational → All migrations work
2. **Developer Setup (MVP)**: + US1 → Any developer can start
3. **Package Consumption**: + US2 → Shared packages usable
4. **Schema Verified**: + US3 → Constraints validated
5. **Storage Ready**: + US4 → File uploads work
6. **Polish**: Final docs and validation

### Solo Developer Strategy (Recommended)

Execute sequentially in priority order:

1. Phase 1 → Phase 2 → Phase 3 (MVP checkpoint)
2. Phase 4 (US2) - packages depend on types generation
3. Phase 5 (US3) + Phase 6 (US4) can interleave
4. Phase 7 (Polish) - final validation

---

## Notes

- [P] tasks = different files, no dependencies, can run in parallel
- [US#] label maps task to specific user story from spec.md
- All migrations use sequential numbering to prevent conflicts
- Core migrations: 00001-00016 (portable PostgreSQL)
- Overlay migrations: 01001-01011 (Supabase-specific)
- No tests requested - verification via Supabase Studio and `pnpm build`
- Solo developer - keep it simple per Constitution Principle VIII
- Commit after each logical group of tasks
