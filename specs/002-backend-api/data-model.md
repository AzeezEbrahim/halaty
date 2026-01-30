# Data Model: Backend API for Halaty Health Records

**Feature**: 002-backend-api
**Date**: 2026-01-30
**Status**: Reference (PRD-1 schema already implemented)

## Overview

The database schema was fully implemented in PRD-1. This document describes the entities relevant to PRD-2 Backend API and their relationships for reference during implementation.

---

## Entity Relationship Diagram

```
┌─────────────────┐
│   auth.users    │  (Supabase Auth)
│   (external)    │
└────────┬────────┘
         │ 1:1 (external_auth_id)
         ▼
┌─────────────────┐
│     users       │
│  (internal)     │
└────────┬────────┘
         │ 1:N
         ▼
┌─────────────────┐      ┌─────────────────┐
│    profiles     │◄────►│  subscriptions  │
│ (owner/family)  │      │ (tier limits)   │
└────────┬────────┘      └─────────────────┘
         │
    ┌────┼────┬────────────┐
    │    │    │            │
    ▼    ▼    ▼            ▼
┌───────┐ ┌────────────┐ ┌─────────────┐
│ docs  │ │  imaging   │ │ medications │
└───────┘ │  studies   │ └─────────────┘
          └─────┬──────┘
                │ 1:N
                ▼
          ┌───────────┐
          │  series   │
          └─────┬─────┘
                │ 1:N
                ▼
          ┌───────────┐
          │ instances │
          └───────────┘
```

---

## Core Entities

### 1. User

**Table**: `users`
**Purpose**: Internal application user linked to Supabase auth

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key (internal ID) |
| external_auth_id | UUID | FK to auth.users.id (Supabase) |
| email | TEXT | User's email (unique) |
| phone | TEXT | Optional phone number (E.164 format) |
| status | ENUM | active, suspended, deleted |
| preferred_language | ENUM | en, ar |
| preferred_theme | ENUM | light, dark, system |
| active_profile_id | UUID | FK to currently active profile |
| created_at | TIMESTAMP | Account creation time |
| updated_at | TIMESTAMP | Last update time |
| deleted_at | TIMESTAMP | Soft delete timestamp |

**Key Relationships**:
- Created automatically by auth trigger on Supabase signup
- Has many profiles (1:N)
- Has one subscription (1:1)

---

### 2. Profile

**Table**: `profiles`
**Purpose**: Health record container for user or family member

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| user_id | UUID | FK to users.id (CASCADE) |
| profile_type | ENUM | owner (1 per user), family_member |
| relationship | ENUM | self, spouse, child, parent, sibling, other |
| first_name | TEXT | Required, 1-100 chars |
| last_name | TEXT | Optional, max 100 chars |
| date_of_birth | DATE | Optional |
| gender | ENUM | male, female, other, prefer_not_to_say |
| avatar_url | TEXT | Storage path to avatar |
| avatar_color | TEXT | Hex color for placeholder |
| height_cm | INT | 0-300, optional |
| weight_kg | DECIMAL | 0-500, optional |
| blood_type | ENUM | A+, A-, B+, B-, AB+, AB-, O+, O- |
| allergies | TEXT[] | Array of allergies |
| chronic_conditions | TEXT[] | Array of conditions |
| important_notes | TEXT | Free text for providers |
| display_order | INT | 1-based sort order |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

**Key Relationships**:
- Belongs to user (N:1)
- Has many documents (1:N)
- Has many imaging studies (1:N)
- Has many medications (1:N)

**Constraints**:
- Only one `profile_type = 'owner'` per user (unique partial index)
- Profile count limited by subscription tier

---

### 3. Document

**Table**: `documents`
**Purpose**: Uploaded health document (PDF, image)

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| profile_id | UUID | FK to profiles.id (CASCADE) |
| title | TEXT | User-provided title, 1-255 chars |
| file_path | TEXT | Storage path |
| file_name | TEXT | Original filename |
| file_size_bytes | BIGINT | Max 50MB (52428800) |
| file_format | ENUM | pdf, jpg, png |
| document_date | DATE | Date of the document |
| hospital_name | TEXT | Optional |
| doctor_name | TEXT | Optional |
| notes | TEXT | User notes |
| tags | TEXT[] | User-defined tags |
| processing_status | ENUM | pending, processing, completed, failed |
| extracted_text | TEXT | OCR result (future) |
| ai_summary | TEXT | AI-generated summary (future) |
| thumbnail_path | TEXT | Storage path to thumbnail |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

**Key Relationships**:
- Belongs to profile (N:1)

**Storage Path**: `{auth.uid()}/{profile_id}/{document_id}.{ext}`

---

### 4. Imaging Study

**Table**: `imaging_studies`
**Purpose**: DICOM study container (CT, MRI, X-ray)

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| profile_id | UUID | FK to profiles.id (CASCADE) |
| title | TEXT | User-provided title |
| study_instance_uid | TEXT | DICOM UID (unique) |
| study_date | DATE | Date of study |
| modality | ENUM | CT, MRI, XRAY, US, PET, MAMMO, OTHER |
| body_part | TEXT | Anatomical region |
| series_count | INT | Number of series |
| image_count | INT | Total images |
| folder_path | TEXT | Storage folder path |
| total_size_bytes | BIGINT | Total size |
| processing_status | ENUM | pending, processing, completed, failed |
| ai_summary | TEXT | AI-generated summary (future) |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

**Key Relationships**:
- Belongs to profile (N:1)
- Has many series (1:N)

---

### 5. Imaging Series

**Table**: `imaging_series`
**Purpose**: Series within a DICOM study

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| study_id | UUID | FK to imaging_studies.id (CASCADE) |
| series_instance_uid | TEXT | DICOM UID (unique) |
| series_number | INT | Series order |
| modality | TEXT | Series-specific modality |
| image_count | INT | Images in this series |
| created_at | TIMESTAMP | |

**Key Relationships**:
- Belongs to study (N:1)
- Has many instances (1:N)

---

### 6. Imaging Instance

**Table**: `imaging_instances`
**Purpose**: Individual DICOM image file

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| series_id | UUID | FK to imaging_series.id (CASCADE) |
| sop_instance_uid | TEXT | DICOM UID (unique) |
| instance_number | INT | Image order in series |
| file_path | TEXT | Storage path |
| width | INT | Image width pixels |
| height | INT | Image height pixels |
| created_at | TIMESTAMP | |

**Storage Path**: `{auth.uid()}/{profile_id}/{study_id}/{series_id}/{instance_id}.dcm`

---

### 7. Medication

**Table**: `medications`
**Purpose**: Medication tracking

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| profile_id | UUID | FK to profiles.id (CASCADE) |
| name | TEXT | Medication name, 1-255 chars |
| dosage | TEXT | Dosage amount |
| frequency | TEXT | How often taken |
| instructions | TEXT | Special instructions |
| start_date | DATE | When started |
| end_date | DATE | When ended (if applicable) |
| is_active | BOOLEAN | Currently taking |
| photo_path | TEXT | Storage path to photo |
| prescribed_by | TEXT | Doctor name |
| prescribed_for | TEXT | Condition/reason |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

**Constraints**:
- start_date <= end_date (when both present)

**Storage Path**: `{auth.uid()}/{profile_id}/{medication_id}.{ext}`

---

### 8. Subscription

**Table**: `subscriptions`
**Purpose**: User subscription and limits

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| user_id | UUID | FK to users.id (CASCADE) |
| tier | ENUM | free, basic, family |
| status | ENUM | active, cancelled, past_due, trialing |
| profile_limit | INT | Max profiles allowed |
| storage_limit_bytes | BIGINT | Max storage |
| ai_credits_monthly | INT | Monthly AI credits |
| current_period_start | TIMESTAMP | |
| current_period_end | TIMESTAMP | |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

**Tier Limits**:
| Tier | Profiles | Storage | AI Credits |
|------|----------|---------|------------|
| free | 2 | 100MB | 30/month |
| basic | 1 | 10GB | 300/month |
| family | 6 | 50GB | 1500/month |

---

## Storage Buckets

| Bucket | Purpose | Max Size | Allowed Types |
|--------|---------|----------|---------------|
| avatars | Profile pictures | 5MB | image/* |
| documents | Health documents | 50MB | pdf, jpg, png |
| imaging | DICOM files | 100MB | application/dicom |
| medications | Medication photos | 10MB | image/* |
| thumbnails | Preview images | 1MB | image/* |

---

## RLS Policy Summary

All tables have Row Level Security enabled:

| Table | Policy | Rule |
|-------|--------|------|
| users | Own data only | `id = (SELECT id FROM users WHERE external_auth_id = auth.uid())` |
| profiles | Own profiles | `user_id = current_user_id()` |
| documents | Own documents | `profile_id IN (SELECT id FROM profiles WHERE user_id = current_user_id())` |
| imaging_* | Own imaging | Same as documents |
| medications | Own medications | Same as documents |

Storage buckets use `auth.uid()` in path for RLS:
- Upload: path must start with `{auth.uid()}/`
- Download: path must start with `{auth.uid()}/`

---

## Indexes

Key indexes for query performance:

| Table | Index | Columns |
|-------|-------|---------|
| users | idx_users_external_auth | external_auth_id |
| users | idx_users_email | email |
| profiles | idx_profiles_user | user_id |
| documents | idx_documents_profile | profile_id |
| documents | idx_documents_date | document_date |
| imaging_studies | idx_imaging_profile | profile_id |
| imaging_studies | idx_imaging_date | study_date |
| medications | idx_medications_profile | profile_id |
| medications | idx_medications_active | profile_id, is_active (partial) |

---

## Notes

- Schema is **already implemented** from PRD-1
- PRD-2 creates the API layer to interact with this schema
- All queries should use the Supabase client with RLS enforcement
- Storage paths must use `auth.uid()` (externalAuthId), not internal user id
