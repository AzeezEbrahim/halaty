# Data Model: Frontend Core

**Feature**: 003-frontend-core
**Date**: 2026-01-30
**Purpose**: Document entities, relationships, and data flow for frontend implementation

## Overview

The frontend consumes data from existing backend queries and mutations. This document describes the entity shapes as they appear in the frontend, their relationships, and the queries/actions that operate on them.

## Core Entities

### User (CurrentUser)

The authenticated user with their active profile and subscription info.

```typescript
interface CurrentUser {
  user: {
    id: string;
    email: string;
    created_at: string;
  };
  activeProfile: Profile | null;
  subscription: {
    plan: 'free' | 'basic' | 'family';
    storage_limit_mb: number;
    max_profiles: number;
  } | null;
}
```

**Source**: `getCurrentUser()` query
**Used By**: Dashboard layout, all authenticated pages

### Profile

A person whose health records are tracked.

```typescript
interface Profile {
  id: string;
  user_id: string;
  first_name: string;
  last_name: string | null;
  relationship: 'self' | 'spouse' | 'child' | 'parent' | 'sibling' | 'other';
  date_of_birth: string | null;
  gender: 'male' | 'female' | 'other' | null;
  height_cm: number | null;
  weight_kg: number | null;
  blood_type: string | null;
  allergies: string[] | null;
  chronic_conditions: string[] | null;
  avatar_url: string | null;
  avatar_color: string | null;
  display_order: number;
  created_at: string;
}

interface ProfileWithStats extends Profile {
  documentsCount: number;
  imagingStudiesCount: number;
  medicationsCount: number;
}
```

**Source**: `getProfiles()`, `getProfile()`, `getProfileWithStats()` queries
**Actions**: `createProfile`, `updateProfile`, `deleteProfile`, `switchProfile`, `uploadAvatar`

### Document

A medical document (PDF, JPG, PNG) uploaded by the user.

```typescript
interface Document {
  id: string;
  profile_id: string;
  title: string;
  document_date: string;
  format: 'pdf' | 'jpg' | 'png';
  file_path: string;
  file_size_bytes: number;
  hospital_name: string | null;
  doctor_name: string | null;
  notes: string | null;
  tags: string[] | null;
  thumbnail_path: string | null;
  created_at: string;
  updated_at: string;
}

interface DocumentStats {
  total: number;
  byFormat: { pdf: number; jpg: number; png: number };
  recentCount: number; // last 30 days
}
```

**Source**: `getDocuments()`, `getDocument()`, `getDocumentStats()`, `getDocumentSignedUrl()` queries
**Actions**: `createDocument`, `updateDocument`, `deleteDocument`

### Imaging Study

A medical imaging study containing DICOM files.

```typescript
interface ImagingStudy {
  id: string;
  profile_id: string;
  study_instance_uid: string;
  study_date: string | null;
  study_description: string | null;
  modality: string | null; // CT, MR, XR, US, etc.
  body_part: string | null;
  institution_name: string | null;
  referring_physician: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface ImagingSeries {
  id: string;
  study_id: string;
  series_instance_uid: string;
  series_number: number | null;
  series_description: string | null;
  modality: string | null;
  instances: ImagingInstance[];
}

interface ImagingInstance {
  id: string;
  series_id: string;
  sop_instance_uid: string;
  instance_number: number | null;
  file_path: string;
  file_size_bytes: number;
}

interface ImagingStudyWithDetails extends ImagingStudy {
  series: ImagingSeries[];
  totalInstances: number;
}

interface ImagingStats {
  total: number;
  byModality: Record<string, number>;
  recentCount: number;
}
```

**Source**: `getImagingStudies()`, `getImagingStudy()`, `getImagingStats()`, `getImagingSignedUrl()` queries
**Actions**: `createImagingStudy`, `updateImagingStudy`, `uploadImagingInstance`, `deleteImagingStudy`

### Medication

A medication record for tracking.

```typescript
interface Medication {
  id: string;
  profile_id: string;
  name: string;
  dosage: string | null;
  frequency: string | null;
  start_date: string | null;
  end_date: string | null;
  instructions: string | null;
  prescribed_by: string | null;
  photo_path: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface MedicationStats {
  total: number;
  active: number;
  inactive: number;
}
```

**Source**: `getMedications()`, `getMedication()`, `getMedicationStats()` queries
**Actions**: `createMedication`, `updateMedication`, `toggleMedicationActive`, `deleteMedication`, `uploadMedicationPhoto`

## Data Flow Diagrams

### Document Upload Flow

```
┌─────────────┐     ┌──────────────┐     ┌─────────────────┐
│ User selects│────▶│ Upload to    │────▶│ Create DB record│
│ file        │     │ Supabase     │     │ (Server Action) │
└─────────────┘     │ Storage      │     └────────┬────────┘
                    └──────────────┘              │
                           │                      ▼
                           │              ┌───────────────┐
                           └──────────────│ revalidatePath│
                                          │ /documents    │
                                          └───────────────┘
```

### Profile Switch Flow

```
┌──────────────┐     ┌───────────────┐     ┌──────────────┐
│ User clicks  │────▶│ switchProfile │────▶│ Update user  │
│ profile      │     │ Server Action │     │ active_profile│
└──────────────┘     └───────────────┘     └──────┬───────┘
                                                   │
                                                   ▼
                                          ┌───────────────┐
                                          │ revalidatePath│
                                          │ /dashboard    │
                                          └───────────────┘
```

## Query Parameters

### Documents Query

```typescript
interface GetDocumentsParams {
  profileId?: string;    // Defaults to active profile
  format?: 'pdf' | 'jpg' | 'png';
  search?: string;       // Searches title, hospital, doctor
  tags?: string[];
  dateFrom?: string;
  dateTo?: string;
  limit?: number;        // Default 20
  offset?: number;       // Default 0
}
```

### Imaging Query

```typescript
interface GetImagingParams {
  profileId?: string;
  modality?: string;     // CT, MR, XR, etc.
  search?: string;       // Searches description, body part
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
  offset?: number;
}
```

### Medications Query

```typescript
interface GetMedicationsParams {
  profileId?: string;
  isActive?: boolean;    // Filter by active status
  search?: string;       // Searches name, prescribed_by
}
```

## Validation Rules (Zod Schemas)

### Document Schema

```typescript
const documentSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200),
  document_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date'),
  hospital_name: z.string().max(200).optional(),
  doctor_name: z.string().max(200).optional(),
  notes: z.string().max(2000).optional(),
  tags: z.array(z.string()).max(10).optional(),
});
```

### Profile Schema (existing)

```typescript
const profileSchema = z.object({
  first_name: z.string().min(1).max(100),
  last_name: z.string().max(100).optional(),
  relationship: z.enum(['self', 'spouse', 'child', 'parent', 'sibling', 'other']),
  date_of_birth: z.string().optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  // ... health metrics
});
```

### Medication Schema

```typescript
const medicationSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  dosage: z.string().max(100).optional(),
  frequency: z.string().max(100).optional(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  instructions: z.string().max(1000).optional(),
  prescribed_by: z.string().max(200).optional(),
});
```

## File Constraints

| Type | Formats | Max Size | Storage Bucket |
|------|---------|----------|----------------|
| Document | PDF, JPG, PNG | 50MB | documents |
| Imaging | DICOM | 100MB | imaging |
| Avatar | JPG, PNG | 5MB | avatars |
| Medication Photo | JPG, PNG | 10MB | medications |

## State Transitions

### Medication Active Status

```
                toggle
┌────────┐ ◀───────────▶ ┌──────────┐
│ Active │               │ Inactive │
└────────┘               └──────────┘
```

### Profile Deletion Rules

- Owner profile (`relationship: 'self'`) cannot be deleted
- Non-owner profiles can be deleted with confirmation
- Deleting a profile removes all associated documents, imaging, medications

## Frontend State Requirements

### Global State (via Server Components)
- Current user (from getCurrentUser)
- Active profile (from user.activeProfile)
- Profile list (for switcher)

### Local State (Client Components)
- Form input values
- Upload progress
- Dialog open/closed
- Filter selections
- Loading states

No global client state management needed - all data fetched per-page via Server Components.
