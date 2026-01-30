# Data Model: Foundation & Complete Database Design

**Feature**: 001-foundation-database | **Date**: 2026-01-30
**Source**: [spec.md](./spec.md), PRD-1-FOUNDATION.md

## Overview

This document defines all database entities for Halaty. The schema follows the dual-layer architecture:
- **Core Layer**: Pure PostgreSQL, portable to any provider
- **Supabase Overlay**: RLS policies, storage, auth hooks

---

## Enums

### User & Profile Enums

| Enum | Values | Description |
|------|--------|-------------|
| `user_status` | active, suspended, deleted | Account state |
| `profile_type` | owner, family_member | Profile ownership |
| `gender` | male, female, other, prefer_not_to_say | Biological/identity |
| `relationship` | self, spouse, child, parent, sibling, other | Family relation |

### Records Enums

| Enum | Values | Description |
|------|--------|-------------|
| `record_type` | document, imaging | Content category |
| `document_format` | pdf, jpg, png | File type |
| `imaging_modality` | CT, MRI, XRAY, US, PET, MAMMO, OTHER | DICOM modality |
| `processing_status` | pending, processing, completed, failed | AI/OCR status |

### System Enums

| Enum | Values | Description |
|------|--------|-------------|
| `share_status` | active, expired, revoked | Share state |
| `subscription_tier` | free, basic, family | Plan level |
| `subscription_status` | active, cancelled, past_due, trialing | Payment state |
| `notification_type` | system, upload, share, subscription, ai | Alert category |
| `notification_priority` | low, normal, high | Urgency |
| `app_language` | en, ar | UI language |
| `app_theme` | light, dark, system | UI theme |

---

## Entity Definitions

### 1. users

**Purpose**: Account holder who authenticates with the system.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | Internal user ID |
| external_auth_id | UUID | UNIQUE, NOT NULL | Maps to auth.users.id |
| email | TEXT | UNIQUE, NOT NULL | Account email |
| phone | TEXT | NULLABLE | Phone number |
| status | user_status | DEFAULT 'active' | Account state |
| preferred_language | app_language | DEFAULT 'en' | UI language |
| preferred_theme | app_theme | DEFAULT 'dark' | UI theme |
| active_profile_id | UUID | FK → profiles.id, NULLABLE | Current active profile |
| created_at | TIMESTAMPTZ | DEFAULT now() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT now() | Last update |
| deleted_at | TIMESTAMPTZ | NULLABLE | Soft delete |

**Indexes**: `idx_users_external_auth_id`, `idx_users_email`

**Validation Rules**:
- Email must be valid format (Zod: `z.string().email()`)
- Phone must be E.164 format if provided
- Status transitions: active → suspended → deleted (one-way)

---

### 2. profiles

**Purpose**: Health record container for an individual (owner or family member).

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | Profile ID |
| user_id | UUID | FK → users.id, NOT NULL | Owner user |
| profile_type | profile_type | NOT NULL | owner or family_member |
| relationship | relationship | NOT NULL | Relation to owner |
| first_name | TEXT | NOT NULL | Given name |
| last_name | TEXT | DEFAULT '' | Family name |
| date_of_birth | DATE | NULLABLE | DOB |
| gender | gender | DEFAULT 'prefer_not_to_say' | Gender |
| avatar_url | TEXT | NULLABLE | Avatar storage path |
| avatar_color | TEXT | NULLABLE | Fallback color hex |
| height_cm | DECIMAL(5,2) | NULLABLE | Height in cm |
| weight_kg | DECIMAL(5,2) | NULLABLE | Weight in kg |
| blood_type | TEXT | NULLABLE | Blood type (A+, O-, etc.) |
| allergies | TEXT[] | DEFAULT '{}' | Known allergies |
| chronic_conditions | TEXT[] | DEFAULT '{}' | Chronic conditions |
| important_notes | TEXT | DEFAULT '' | Healthcare provider info |
| display_order | INTEGER | DEFAULT 1 | Sort order in profile list |
| created_at | TIMESTAMPTZ | DEFAULT now() | |
| updated_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_profiles_user_id`

**Constraints**:
- One `owner` profile type per user (enforced by unique partial index)
- `display_order` must be > 0

**Validation Rules**:
- first_name: 1-100 characters
- height_cm: 0-300 if provided
- weight_kg: 0-500 if provided
- blood_type: must match pattern (A|B|AB|O)[+-]

---

### 3. documents

**Purpose**: Uploaded file (PDF/JPG/PNG) containing health information.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | |
| profile_id | UUID | FK → profiles.id, NOT NULL | Owner profile |
| title | TEXT | NOT NULL | Display title |
| file_path | TEXT | NOT NULL | Storage path |
| file_name | TEXT | NOT NULL | Original filename |
| file_size_bytes | BIGINT | NOT NULL | File size |
| file_format | document_format | NOT NULL | pdf/jpg/png |
| document_date | DATE | NULLABLE | Date on document |
| hospital_name | TEXT | NULLABLE | Source hospital |
| doctor_name | TEXT | NULLABLE | Doctor name |
| notes | TEXT | DEFAULT '' | User notes |
| tags | TEXT[] | DEFAULT '{}' | Searchable tags |
| processing_status | processing_status | DEFAULT 'pending' | AI status |
| extracted_text | TEXT | NULLABLE | OCR result |
| ai_summary | TEXT | NULLABLE | AI summary |
| thumbnail_path | TEXT | NULLABLE | Thumbnail storage path |
| created_at | TIMESTAMPTZ | DEFAULT now() | |
| updated_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_documents_profile_id`, `idx_documents_processing_status`, `idx_documents_tags` (GIN)

**Validation Rules**:
- title: 1-255 characters
- file_size_bytes: > 0, <= 50MB (52428800)
- tags: each tag 1-50 characters

---

### 4. imaging_studies

**Purpose**: DICOM medical imaging study containing series and instances.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | |
| profile_id | UUID | FK → profiles.id, NOT NULL | Owner profile |
| title | TEXT | NOT NULL | Display title |
| study_instance_uid | TEXT | UNIQUE, NOT NULL | DICOM Study UID |
| study_date | DATE | NULLABLE | Study date |
| modality | imaging_modality | NOT NULL | CT/MRI/etc. |
| body_part | TEXT | NULLABLE | Body part examined |
| series_count | INTEGER | DEFAULT 0 | Number of series |
| image_count | INTEGER | DEFAULT 0 | Total images |
| folder_path | TEXT | NOT NULL | Storage folder |
| total_size_bytes | BIGINT | DEFAULT 0 | Total size |
| processing_status | processing_status | DEFAULT 'pending' | |
| ai_summary | TEXT | NULLABLE | |
| created_at | TIMESTAMPTZ | DEFAULT now() | |
| updated_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_imaging_studies_profile_id`, `idx_imaging_studies_study_uid`

---

### 5. imaging_series

**Purpose**: DICOM series within a study.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| study_id | UUID | FK → imaging_studies.id, NOT NULL | Parent study |
| series_instance_uid | TEXT | UNIQUE, NOT NULL | DICOM Series UID |
| series_number | INTEGER | NULLABLE | Series number |
| modality | imaging_modality | NOT NULL | Series modality |
| image_count | INTEGER | DEFAULT 0 | |
| created_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_imaging_series_study_id`

---

### 6. imaging_instances

**Purpose**: Individual DICOM image within a series.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| series_id | UUID | FK → imaging_series.id, NOT NULL | Parent series |
| sop_instance_uid | TEXT | UNIQUE, NOT NULL | DICOM SOP UID |
| instance_number | INTEGER | NULLABLE | |
| file_path | TEXT | NOT NULL | Storage path |
| width | INTEGER | NULLABLE | Pixel width |
| height | INTEGER | NULLABLE | Pixel height |
| created_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_imaging_instances_series_id`

---

### 7. lab_results

**Purpose**: Extracted test result from a document.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| document_id | UUID | FK → documents.id, NOT NULL | Source document |
| profile_id | UUID | FK → profiles.id, NOT NULL | Owner profile |
| test_name | TEXT | NOT NULL | Test name |
| test_code | TEXT | NULLABLE | LOINC code if available |
| value | DECIMAL(18,6) | NOT NULL | Result value |
| unit | TEXT | NOT NULL | Unit of measure |
| reference_min | DECIMAL(18,6) | NULLABLE | Normal range min |
| reference_max | DECIMAL(18,6) | NULLABLE | Normal range max |
| is_abnormal | BOOLEAN | DEFAULT false | Out of range |
| is_critical | BOOLEAN | DEFAULT false | Critical flag |
| test_date | DATE | NULLABLE | Test date |
| extraction_confidence | DECIMAL(3,2) | NULLABLE | AI confidence 0.00-1.00 |
| verified_by_user | BOOLEAN | DEFAULT false | User verified |
| created_at | TIMESTAMPTZ | DEFAULT now() | |
| updated_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_lab_results_document_id`, `idx_lab_results_profile_id`, `idx_lab_results_test_date`

---

### 8. vital_signs

**Purpose**: Health measurement (blood pressure, heart rate, etc.).

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| profile_id | UUID | FK → profiles.id, NOT NULL | Owner profile |
| document_id | UUID | FK → documents.id, NULLABLE | Source document if extracted |
| vital_type | TEXT | NOT NULL | bp, hr, temp, weight, etc. |
| value_primary | DECIMAL(10,2) | NOT NULL | Primary value (systolic) |
| value_secondary | DECIMAL(10,2) | NULLABLE | Secondary (diastolic) |
| unit | TEXT | NOT NULL | mmHg, bpm, etc. |
| measurement_date | DATE | NULLABLE | When measured |
| measurement_method | TEXT | NULLABLE | manual, device, extracted |
| notes | TEXT | DEFAULT '' | |
| created_at | TIMESTAMPTZ | DEFAULT now() | |
| updated_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_vital_signs_profile_id`, `idx_vital_signs_type_date`

---

### 9. case_studies

**Purpose**: Curated collection of documents/images for sharing.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| profile_id | UUID | FK → profiles.id, NOT NULL | Subject profile |
| created_by_user_id | UUID | FK → users.id, NOT NULL | Creator |
| title | TEXT | NOT NULL | Display title |
| description | TEXT | DEFAULT '' | Description |
| patient_display_name | TEXT | NOT NULL | Privacy-controlled name |
| chief_complaint | TEXT | NULLABLE | Main concern |
| history_summary | TEXT | NULLABLE | Brief history |
| created_at | TIMESTAMPTZ | DEFAULT now() | |
| updated_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_case_studies_profile_id`, `idx_case_studies_user_id`

---

### 10. case_study_items

**Purpose**: Links documents/imaging to a case study.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| case_study_id | UUID | FK → case_studies.id, NOT NULL | Parent case |
| document_id | UUID | FK → documents.id, NULLABLE | Document ref |
| imaging_study_id | UUID | FK → imaging_studies.id, NULLABLE | Imaging ref |
| display_order | INTEGER | DEFAULT 1 | Sort order |
| context_notes | TEXT | DEFAULT '' | Item-specific notes |
| include_ai_summary | BOOLEAN | DEFAULT true | Include AI summary |
| include_extracted_data | BOOLEAN | DEFAULT true | Include labs/vitals |
| created_at | TIMESTAMPTZ | DEFAULT now() | |

**Constraints**: CHECK (document_id IS NOT NULL OR imaging_study_id IS NOT NULL)

**Indexes**: `idx_case_study_items_case_id`

---

### 11. shares

**Purpose**: Access grant for a case study.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| case_study_id | UUID | FK → case_studies.id, NOT NULL | Shared case |
| share_token | TEXT | UNIQUE, NOT NULL | URL token |
| short_code | TEXT | UNIQUE, NOT NULL | Manual entry code |
| status | share_status | DEFAULT 'active' | |
| requires_password | BOOLEAN | DEFAULT false | |
| password_hash | TEXT | NULLABLE | bcrypt hash |
| expires_at | TIMESTAMPTZ | NULLABLE | NULL = never |
| view_count | INTEGER | DEFAULT 0 | |
| shared_via | TEXT | NULLABLE | link, qr, email |
| created_at | TIMESTAMPTZ | DEFAULT now() | |
| updated_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_shares_case_study_id`, `idx_shares_token`, `idx_shares_short_code`

---

### 12. share_access_logs

**Purpose**: Track who accessed a share.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| share_id | UUID | FK → shares.id, NOT NULL | |
| accessed_at | TIMESTAMPTZ | DEFAULT now() | |
| ip_address | INET | NULLABLE | |
| user_agent | TEXT | NULLABLE | |

**Indexes**: `idx_share_access_logs_share_id`

---

### 13. medications

**Purpose**: Tracked medication with dosage and status.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| profile_id | UUID | FK → profiles.id, NOT NULL | |
| name | TEXT | NOT NULL | Medication name |
| dosage | TEXT | NULLABLE | e.g., "500mg" |
| frequency | TEXT | NULLABLE | e.g., "twice daily" |
| instructions | TEXT | DEFAULT '' | |
| start_date | DATE | NULLABLE | |
| end_date | DATE | NULLABLE | |
| is_active | BOOLEAN | DEFAULT true | |
| photo_path | TEXT | NULLABLE | Storage path |
| prescribed_by | TEXT | NULLABLE | Doctor name |
| prescribed_for | TEXT | NULLABLE | Condition |
| created_at | TIMESTAMPTZ | DEFAULT now() | |
| updated_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_medications_profile_id`, `idx_medications_active`

---

### 14. subscriptions

**Purpose**: User's subscription tier and limits.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id, UNIQUE, NOT NULL | |
| tier | subscription_tier | DEFAULT 'free' | |
| status | subscription_status | DEFAULT 'active' | |
| polar_subscription_id | TEXT | NULLABLE | Polar.sh ID |
| max_profiles | INTEGER | NOT NULL | Limit |
| max_records | INTEGER | NOT NULL | Limit |
| max_storage_bytes | BIGINT | NOT NULL | Limit |
| max_case_studies | INTEGER | NOT NULL | Limit |
| max_shares | INTEGER | NOT NULL | Limit |
| current_period_start | TIMESTAMPTZ | NULLABLE | Billing period |
| current_period_end | TIMESTAMPTZ | NULLABLE | |
| created_at | TIMESTAMPTZ | DEFAULT now() | |
| updated_at | TIMESTAMPTZ | DEFAULT now() | |

**Default Limits by Tier**:

| Tier | Profiles | Records | Storage | Case Studies | Shares |
|------|----------|---------|---------|--------------|--------|
| free | 1 | 10 | 100MB | 1 | 1 |
| basic | 1 | 100 | 10GB | 10 | 10 |
| family | 6 | 500 | 50GB | 50 | 50 |

---

### 15. ai_credits

**Purpose**: Track AI credits per user.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id, NOT NULL | |
| credits_remaining | INTEGER | DEFAULT 0 | |
| credits_monthly_allocation | INTEGER | NOT NULL | |
| period_start | TIMESTAMPTZ | NOT NULL | |
| period_end | TIMESTAMPTZ | NOT NULL | |
| created_at | TIMESTAMPTZ | DEFAULT now() | |
| updated_at | TIMESTAMPTZ | DEFAULT now() | |

---

### 16. ai_credit_transactions

**Purpose**: Log of credit usage.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id, NOT NULL | |
| credits_used | INTEGER | NOT NULL | |
| operation | TEXT | NOT NULL | ocr, summary, etc. |
| reference_type | TEXT | NULLABLE | document, imaging |
| reference_id | UUID | NULLABLE | |
| created_at | TIMESTAMPTZ | DEFAULT now() | |

---

### 17. storage_usage

**Purpose**: Track storage bytes by category.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id, UNIQUE, NOT NULL | |
| documents_bytes | BIGINT | DEFAULT 0 | |
| imaging_bytes | BIGINT | DEFAULT 0 | |
| avatars_bytes | BIGINT | DEFAULT 0 | |
| medications_bytes | BIGINT | DEFAULT 0 | |
| thumbnails_bytes | BIGINT | DEFAULT 0 | |
| total_bytes | BIGINT | GENERATED ALWAYS AS (...) STORED | Computed |
| documents_count | INTEGER | DEFAULT 0 | |
| imaging_studies_count | INTEGER | DEFAULT 0 | |
| updated_at | TIMESTAMPTZ | DEFAULT now() | |

---

### 18. notifications

**Purpose**: System messages to user.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id, NOT NULL | |
| type | notification_type | NOT NULL | |
| priority | notification_priority | DEFAULT 'normal' | |
| title | TEXT | NOT NULL | |
| message | TEXT | NOT NULL | |
| reference_type | TEXT | NULLABLE | document, share, etc. |
| reference_id | UUID | NULLABLE | |
| read_at | TIMESTAMPTZ | NULLABLE | |
| dismissed_at | TIMESTAMPTZ | NULLABLE | |
| created_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_notifications_user_id`, `idx_notifications_unread`

---

### 19. processing_jobs

**Purpose**: Background task tracking.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| pgboss_job_id | TEXT | NULLABLE | pgboss reference |
| job_type | TEXT | NOT NULL | ocr, ai_summary, etc. |
| status | processing_status | DEFAULT 'pending' | |
| document_id | UUID | FK → documents.id, NULLABLE | |
| imaging_study_id | UUID | FK → imaging_studies.id, NULLABLE | |
| progress_percent | INTEGER | DEFAULT 0 | 0-100 |
| result | JSONB | NULLABLE | Job output |
| error | TEXT | NULLABLE | Error message |
| started_at | TIMESTAMPTZ | NULLABLE | |
| completed_at | TIMESTAMPTZ | NULLABLE | |
| created_at | TIMESTAMPTZ | DEFAULT now() | |

---

### 20. audit_logs

**Purpose**: Record of data changes.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| user_id | UUID | FK → users.id, NULLABLE | Actor |
| action | TEXT | NOT NULL | insert, update, delete |
| entity_type | TEXT | NOT NULL | Table name |
| entity_id | UUID | NOT NULL | Row ID |
| old_values | JSONB | NULLABLE | Before |
| new_values | JSONB | NULLABLE | After |
| ip_address | INET | NULLABLE | |
| user_agent | TEXT | NULLABLE | |
| created_at | TIMESTAMPTZ | DEFAULT now() | |

**Indexes**: `idx_audit_logs_entity`, `idx_audit_logs_user_id`, `idx_audit_logs_created_at`

---

## Entity Relationships Diagram

```
users (1) ─────────────────────┬─── (N) profiles
  │                            │
  │                            └─── (N) documents
  │                                      │
  │                                      └─── (N) lab_results
  │                                      │
  │                                      └─── (N) vital_signs
  │                            │
  │                            └─── (N) imaging_studies
  │                                      │
  │                                      └─── (N) imaging_series
  │                                               │
  │                                               └─── (N) imaging_instances
  │                            │
  │                            └─── (N) medications
  │                            │
  │                            └─── (N) case_studies
  │                                      │
  │                                      └─── (N) case_study_items
  │                                      │
  │                                      └─── (N) shares
  │                                               │
  │                                               └─── (N) share_access_logs
  │
  ├─── (1) subscriptions
  ├─── (N) ai_credits
  ├─── (N) ai_credit_transactions
  ├─── (1) storage_usage
  ├─── (N) notifications
  └─── (N) audit_logs
```

---

## State Transitions

### User Status
```
active → suspended → deleted (irreversible)
```

### Document Processing Status
```
pending → processing → completed
                   └→ failed (can retry → pending)
```

### Share Status
```
active → expired (automatic on expires_at)
     └→ revoked (manual)
```

### Subscription Status
```
active → cancelled → (resubscribe) → active
     └→ past_due → (payment) → active
               └→ cancelled
trialing → active
       └→ cancelled
```
