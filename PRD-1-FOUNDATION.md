# Halaty PRD Plan

## PRD-overview: Project Structure

### PRD Breakdown

| PRD | Focus | Scope |
|-----|-------|-------|
| **PRD-1** | Foundation & Database | Packages, configs, env files, complete DB schema, migrations |
| **PRD-2** (deffered)| Backend API | Supabase Edge Functions, API routes, auth flow, file processing |
| **PRD-3** (deffered)| Frontend Core | Pages, components, auth UI, profile switching, RTL/LTR |
| **PRD-4** (deffered)| Features & Polish | AI integration, DICOM viewer, sharing, notifications |

### Tech Stack
- **Frontend**: Next.js 16 + React 19 + Tailwind + shadcn/ui
- **Monorepo**: Turborepo + pnpm workspaces
- **Backend**: Supabase (Auth, DB, Storage) + Railway (workers)
- **Queue**: pgboss
- **Payments**: polar.sh

---

## PRD-1: Foundation & Complete Database Design

### 1. New Packages to Create

#### 1.1 `packages/supabase/`
Centralized Supabase client and types.

```
packages/supabase/
├── package.json
├── tsconfig.json
└── src/
    ├── index.ts
    ├── client.ts          # Browser client
    ├── server.ts          # Server client (SSR/API)
    ├── middleware.ts      # Auth middleware helper
    ├── types/
    │   └── database.ts    # Auto-generated types
    └── storage/
        └── buckets.ts     # Bucket constants & path helpers
```

**Dependencies**: `@supabase/supabase-js`, `@supabase/ssr`

#### 1.2 `packages/types/`
Shared TypeScript types and Zod schemas.

```
packages/types/
├── package.json
├── tsconfig.json
└── src/
    ├── index.ts
    ├── user.ts
    ├── profile.ts
    ├── records.ts
    ├── case-study.ts
    ├── medication.ts
    ├── subscription.ts
    ├── notification.ts
    └── schemas/
        └── *.schema.ts    # Zod validation schemas
```

---

### 2. Environment Files

#### Root `.env.example`
```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=

# AI Services
OPENAI_API_KEY=

# Payments
POLAR_API_KEY=
POLAR_WEBHOOK_SECRET=

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

#### `apps/web/.env.local.example`
```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

 <!-- halaty git:(develop) supabase status --output=json
Stopped services: [supabase_imgproxy_halaty supabase_analytics_halaty supabase_vector_halaty supabase_pooler_halaty]
{
  "ANON_KEY": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0",
  "API_URL": "http://127.0.0.1:54321",
  "DB_URL": "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  "FUNCTIONS_URL": "http://127.0.0.1:54321/functions/v1",
  "GRAPHQL_URL": "http://127.0.0.1:54321/graphql/v1",
  "INBUCKET_URL": "http://127.0.0.1:54324",
  "JWT_SECRET": "super-secret-jwt-token-with-at-least-32-characters-long",
  "MAILPIT_URL": "http://127.0.0.1:54324",
  "MCP_URL": "http://127.0.0.1:54321/mcp",
  "PUBLISHABLE_KEY": "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH",
  "REST_URL": "http://127.0.0.1:54321/rest/v1",
  "S3_PROTOCOL_ACCESS_KEY_ID": "625729a08b95bf1b7ff351a663f3a23c",
  "S3_PROTOCOL_ACCESS_KEY_SECRET": "850181e4652dd023b7a98c58ae0d2d34bd487ee0cc3254aed6eda37307425907",
  "S3_PROTOCOL_REGION": "local",
  "SECRET_KEY": "sb_secret_N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz",
  "SERVICE_ROLE_KEY": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU",
  "STORAGE_S3_URL": "http://127.0.0.1:54321/storage/v1/s3",
  "STUDIO_URL": "http://127.0.0.1:54323"
} -->

---

### 3. Database Schema Design

#### 3.1 Enums
```sql
-- User/Profile
user_status: active, suspended, deleted
profile_type: owner, family_member
gender: male, female, other, prefer_not_to_say
relationship: self, spouse, child, parent, sibling, other

-- Records
record_type: document, imaging
document_format: pdf, jpg, png
imaging_modality: CT, MRI, XRAY, US, PET, MAMMO, OTHER
processing_status: pending, processing, completed, failed

-- Sharing
share_status: active, expired, revoked

-- Subscription
subscription_tier: free, basic, family
subscription_status: active, cancelled, past_due, trialing

-- Notifications
notification_type: system, upload, share, subscription, ai
notification_priority: low, normal, high

-- Preferences
app_language: en, ar
app_theme: light, dark, system
```

#### 3.2 Core Tables

**users** (separate from auth.users)
| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | Internal user ID |
| external_auth_id | UUID UNIQUE | Maps to auth.users.id |
| email | TEXT UNIQUE | |
| phone | TEXT | |
| status | user_status | |
| preferred_language | app_language | Default: 'en' |
| preferred_theme | app_theme | Default: 'dark' |
| active_profile_id | UUID FK | Current active profile |
| created_at, updated_at, deleted_at | TIMESTAMPTZ | |

**profiles** (owner + family members)
| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| user_id | UUID FK | |
| profile_type | profile_type | owner or family_member |
| relationship | relationship | |
| first_name, last_name | TEXT | |
| date_of_birth | DATE | |
| gender | gender | |
| avatar_url, avatar_color | TEXT | |
| height_cm, weight_kg | DECIMAL | |
| blood_type | TEXT | |
| allergies, chronic_conditions | TEXT[] | |
| important_notes | TEXT | Healthcare provider info |
| display_order | INTEGER | |

#### 3.3 Health Records Tables

**documents** (PDF/JPG/PNG)
| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| profile_id | UUID FK | |
| title | TEXT | |
| file_path, file_name | TEXT | Storage reference |
| file_size_bytes | BIGINT | |
| file_format | document_format | |
| document_date | DATE | |
| hospital_name, doctor_name | TEXT | |
| notes | TEXT | |
| tags | TEXT[] | |
| processing_status | processing_status | |
| extracted_text | TEXT | OCR result |
| ai_summary | TEXT | |
| thumbnail_path | TEXT | |

**imaging_studies** (DICOM)
| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| profile_id | UUID FK | |
| title | TEXT | |
| study_instance_uid | TEXT UNIQUE | DICOM UID |
| study_date | DATE | |
| modality | imaging_modality | |
| body_part | TEXT | |
| series_count, image_count | INTEGER | |
| folder_path | TEXT | Storage folder |
| total_size_bytes | BIGINT | |
| processing_status | processing_status | |
| ai_summary | TEXT | |

**imaging_series** / **imaging_instances**
- Series: series_instance_uid, series_number, modality, image_count
- Instances: sop_instance_uid, instance_number, file_path, dimensions

#### 3.4 Extracted Health Data

**lab_results**
| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| document_id | UUID FK | Source document |
| profile_id | UUID FK | |
| test_name, test_code | TEXT | LOINC if available |
| value | DECIMAL | |
| unit | TEXT | |
| reference_min, reference_max | DECIMAL | |
| is_abnormal, is_critical | BOOLEAN | |
| test_date | DATE | |
| extraction_confidence | DECIMAL | 0.00-1.00 |
| verified_by_user | BOOLEAN | |

**vital_signs**
- vital_type, value_primary, value_secondary, unit
- measurement_date, measurement_method
- Source document reference (optional)

#### 3.5 Case Studies & Sharing

**case_studies**
| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| profile_id | UUID FK | |
| created_by_user_id | UUID FK | |
| title, description | TEXT | |
| patient_display_name | TEXT | Privacy-controlled |
| chief_complaint | TEXT | |
| history_summary | TEXT | |

**case_study_items**
- Links documents/imaging to case study
- document_id OR imaging_study_id (constraint)
- display_order, context_notes
- include_ai_summary, include_extracted_data flags

**shares**
| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| case_study_id | UUID FK | |
| share_token | TEXT UNIQUE | URL token |
| short_code | TEXT UNIQUE | Manual entry code |
| status | share_status | |
| requires_password | BOOLEAN | |
| expires_at | TIMESTAMPTZ | NULL = never |
| view_count | INTEGER | |
| shared_via | TEXT | link, qr, email |

**share_access_logs**
- share_id, accessed_at, ip_address, user_agent

#### 3.6 Medications

**medications**
| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| profile_id | UUID FK | |
| name | TEXT | |
| dosage, frequency | TEXT | |
| instructions | TEXT | |
| start_date, end_date | DATE | |
| is_active | BOOLEAN | |
| photo_path | TEXT | |
| prescribed_by, prescribed_for | TEXT | |

#### 3.7 Subscriptions & Credits

**subscriptions**
| Column | Type | Notes |
|--------|------|-------|
| id | UUID PK | |
| user_id | UUID FK UNIQUE | |
| tier | subscription_tier | |
| status | subscription_status | |
| polar_subscription_id | TEXT | |
| max_profiles, max_records | INTEGER | Denormalized limits |
| max_storage_bytes | BIGINT | |
| max_case_studies, max_shares | INTEGER | |

**ai_credits**
- user_id, credits_remaining, credits_monthly_allocation
- period_start, period_end

**ai_credit_transactions**
- Transaction log for credit usage

**storage_usage**
- Tracks bytes used per category (documents, imaging, etc.)
- Counts for quick limit checks

#### 3.8 Supporting Tables

**notifications**
- type, priority, title, message
- reference_type, reference_id
- read_at, dismissed_at

**processing_jobs**
- pgboss_job_id, job_type, status
- document_id or imaging_study_id reference
- progress_percent, result, error

**audit_logs**
- action, entity_type, entity_id
- old_values, new_values (JSONB)
- ip_address, user_agent

---

### 4. Storage Buckets

| Bucket | Public | Max Size | Types |
|--------|--------|----------|-------|
| avatars | Yes | 5MB | image/* |
| documents | No | 50MB | pdf, jpg, png |
| imaging | No | 500MB/study | application/dicom |
| medications | No | 10MB | image/* |
| thumbnails | No | 1MB | image/* |

**Path patterns:**
- avatars: `{user_id}/{profile_id}/{filename}`
- documents: `{user_id}/{profile_id}/{document_id}.{ext}`
- imaging: `{user_id}/{profile_id}/{study_id}/series_{n}/instance_{n}.dcm`

---

### 5. Migration Files (Dual-Layer Architecture)

The migrations are split into **core** (portable PostgreSQL) and **supabase-overlay** (Supabase-specific). This ensures no vendor lock-in.

```
supabase/migrations/
│
├── core/                              # Pure PostgreSQL - portable to any provider
│   ├── 00001_extensions.sql           # uuid-ossp, pgcrypto, pg_trgm
│   ├── 00002_enums.sql                # All enum types
│   ├── 00003_users.sql                # users table (NO auth.users reference)
│   ├── 00004_profiles.sql             # profiles + FK to users
│   ├── 00005_documents.sql            # documents table
│   ├── 00006_imaging.sql              # imaging_studies, series, instances
│   ├── 00007_health_data.sql          # lab_results, vital_signs
│   ├── 00008_case_studies.sql         # case_studies, case_study_items
│   ├── 00009_shares.sql               # shares, share_access_logs
│   ├── 00010_medications.sql          # medications
│   ├── 00011_subscriptions.sql        # subscriptions, ai_credits, storage_usage
│   ├── 00012_notifications.sql        # notifications
│   ├── 00013_jobs.sql                 # processing_jobs
│   ├── 00014_audit.sql                # audit_logs
│   ├── 00015_functions_core.sql       # Pure SQL functions (no auth.uid())
│   └── 00016_triggers.sql             # updated_at, audit triggers
│
└── supabase-overlay/                  # Supabase-specific - swap for other providers
    ├── 01001_rls_enable.sql           # Enable RLS on all tables
    ├── 01002_rls_users.sql            # User isolation policies (uses auth.uid())
    ├── 01003_rls_profiles.sql         # Profile access policies
    ├── 01004_rls_records.sql          # Documents & imaging policies
    ├── 01005_rls_case_studies.sql     # Case studies & shares policies
    ├── 01006_rls_medications.sql      # Medications policies
    ├── 01007_rls_subscriptions.sql    # Subscriptions policies
    ├── 01008_storage_buckets.sql      # Supabase Storage bucket creation
    ├── 01009_storage_policies.sql     # Storage access policies
    ├── 01010_auth_hooks.sql           # Auth trigger: on_auth_user_created
    └── 01011_functions_supabase.sql   # Functions using auth.uid(), auth.jwt()
```

#### Core Layer Principles
- **No `auth.` schema references** - uses `external_auth_id` column instead
- **No RLS** - authorization handled in application layer
- **No Supabase Storage** - uses generic `file_path` columns
- **Standard PostgreSQL** - works on any Postgres 15+ (RDS, Neon, Railway, etc.)

#### Supabase Overlay Principles
- **RLS policies** use `auth.uid()` to map to `users.external_auth_id`
- **Storage buckets** and access policies
- **Auth hooks** for automatic user/profile creation on signup
- **Functions** that leverage Supabase auth context

#### Migration Execution Order
```bash
# Core first (always required)
supabase/migrations/core/00001_extensions.sql
supabase/migrations/core/00002_enums.sql
# ... all core migrations in order

# Then overlay (Supabase-specific)
supabase/migrations/supabase-overlay/01001_rls_enable.sql
# ... all overlay migrations in order
```



---

### 6. Root Config Updates

**package.json scripts:**
```json
{
  "db:start": "supabase start",
  "db:stop": "supabase stop",
  "db:reset": "supabase db reset",
  "db:generate": "supabase gen types typescript --local > packages/supabase/src/types/database.ts"
}
```

**turbo.json tasks:**
```json
{
  "db:generate": { "cache": false },
  "db:reset": { "cache": false }
}
```

---

### 7. Implementation Checklist

- [ ] Create `packages/supabase/` with client configuration
- [ ] Create `packages/types/` with TypeScript types
- [ ] Create `.env.example` files (root + apps/web)
- [ ] Create all migration files in order
- [ ] Create seed.sql for development data
- [ ] Update root package.json with db scripts
- [ ] Update turbo.json with db tasks
- [ ] Run migrations and generate types
- [ ] Verify Supabase local dev works

---

### 8. Verification

1. Run `pnpm db:start` - Supabase local starts
2. Run `pnpm db:reset` - Migrations apply successfully
3. Run `pnpm db:generate` - Types generate to packages/supabase
4. Verify tables exist in Supabase Studio (localhost:54323)
5. Verify storage buckets created
6. Run `turbo build` - No type errors
7. Test basic Supabase client connection from apps/web
