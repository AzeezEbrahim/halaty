# @workspace/types

Centralized TypeScript types and Zod validation schemas for Halaty.

## Installation

This package is included in the monorepo. Add it to your package dependencies:

```json
{
  "dependencies": {
    "@workspace/types": "workspace:*"
  }
}
```

## Usage

### Importing Types

```typescript
// Import specific types
import type {
  User,
  Profile,
  Document,
  ImagingStudy
} from '@workspace/types';

// Import enums and constants
import {
  BLOOD_TYPES,
  VITAL_TYPES,
  TIER_LIMITS,
  MEDICATION_FREQUENCIES
} from '@workspace/types';

// Use types
const user: User = await getUser();
const profile: Profile = await getProfile();
```

### Domain Types

Each entity has three type variants:

```typescript
import type {
  Profile,       // Full row from database
  ProfileInsert, // Fields for INSERT
  ProfileUpdate  // Fields for UPDATE
} from '@workspace/types';
```

### Extended Types

Rich types with computed fields or relationships:

```typescript
import type {
  ProfileWithStats,      // Profile + record counts
  DocumentWithExtractedData, // Document + lab results + vitals
  SubscriptionWithUsage  // Subscription + storage usage
} from '@workspace/types';
```

### Validation Schemas

```typescript
import {
  profileInsertSchema,
  profileUpdateSchema,
  documentInsertSchema
} from '@workspace/types/schemas';

// Validate input
const result = profileUpdateSchema.safeParse(formData);

if (!result.success) {
  // Handle validation errors
  const errors = result.error.flatten();
  console.error(errors.fieldErrors);
  return;
}

// Use validated data
const validData = result.data;
```

### Schema Type Inference

```typescript
import type { ProfileUpdateInput } from '@workspace/types/schemas';

// Type-safe form handling
function handleSubmit(data: ProfileUpdateInput) {
  // data is fully typed based on schema
}
```

## Available Types

### User & Profile

```typescript
import type {
  // Row types
  User, UserInsert, UserUpdate,
  Profile, ProfileInsert, ProfileUpdate,

  // Enums
  UserStatus, AppLanguage, AppTheme,
  ProfileType, Gender, Relationship, BloodType,

  // Extended types
  UserWithActiveProfile,
  ProfileWithStats,
  ProfileSummary,
  ProfileMedicalInfo,
} from '@workspace/types';

import { BLOOD_TYPES } from '@workspace/types';
// ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
```

### Health Records

```typescript
import type {
  // Documents
  Document, DocumentInsert, DocumentUpdate,
  DocumentWithExtractedData, DocumentSummary,

  // Imaging
  ImagingStudy, ImagingSeries, ImagingInstance,
  ImagingStudyWithSeries, ImagingStudySummary,

  // Lab Results
  LabResult, LabResultInsert, LabResultUpdate,
  LabResultWithStatus, LabResultTrend,

  // Vital Signs
  VitalSign, VitalSignInsert, VitalSignUpdate,
  VitalSignDisplay,

  // Enums
  RecordType, DocumentFormat, ImagingModality, ProcessingStatus,
  VitalType,
} from '@workspace/types';

import { VITAL_TYPES } from '@workspace/types';
// ['blood_pressure', 'heart_rate', 'temperature', ...]
```

### Case Studies & Sharing

```typescript
import type {
  CaseStudy, CaseStudyInsert, CaseStudyUpdate,
  CaseStudyItem, CaseStudyItemInsert,
  CaseStudyWithItems, CaseStudySummary,

  Share, ShareInsert, ShareUpdate,
  ShareAccessLog,
  ShareWithStats, ShareLink,
  ShareCreateOptions, ShareAccessResult,

  ShareStatus,
} from '@workspace/types';
```

### Medications

```typescript
import type {
  Medication, MedicationInsert, MedicationUpdate,
  MedicationWithStatus, MedicationSummary,
  MedicationsGrouped, MedicationFrequency,
  MedicationReminder,
} from '@workspace/types';

import { MEDICATION_FREQUENCIES } from '@workspace/types';
// ['Once daily', 'Twice daily', ...]
```

### Subscriptions & Billing

```typescript
import type {
  Subscription, SubscriptionInsert, SubscriptionUpdate,
  SubscriptionWithUsage, TierLimits,

  AiCredits, AiCreditTransaction,
  AiCreditsUsage,

  StorageUsage, StorageUsageDisplay,

  SubscriptionTier, SubscriptionStatus, AiOperation,
} from '@workspace/types';

import { TIER_LIMITS, AI_OPERATIONS } from '@workspace/types';
```

### Notifications & Audit

```typescript
import type {
  Notification, NotificationInsert, NotificationUpdate,
  NotificationDisplay, NotificationsGrouped, NotificationCounts,

  ProcessingJob, ProcessingJobInsert,
  ProcessingJobDisplay,

  AuditLog, AuditLogInsert,
  AuditLogDisplay, AuditLogFilters,

  NotificationType, NotificationPriority, JobType, AuditAction,
} from '@workspace/types';

import { JOB_TYPES, AUDIT_ACTIONS } from '@workspace/types';
```

## Validation Schemas

### User Schemas

```typescript
import {
  userInsertSchema,
  userUpdateSchema,
  userPreferencesSchema,
  userStatusChangeSchema,
} from '@workspace/types/schemas';
```

### Profile Schemas

```typescript
import {
  profileInsertSchema,
  profileUpdateSchema,
  profileMedicalInfoSchema,
  profileReorderSchema,
  bloodTypeSchema,
  avatarColorSchema,
} from '@workspace/types/schemas';
```

### Record Schemas

```typescript
import {
  documentInsertSchema,
  documentUpdateSchema,
  imagingStudyInsertSchema,
  imagingStudyUpdateSchema,
  labResultInsertSchema,
  labResultUpdateSchema,
  vitalSignInsertSchema,
  vitalSignUpdateSchema,
} from '@workspace/types/schemas';
```

### Medication Schemas

```typescript
import {
  medicationInsertSchema,
  medicationUpdateSchema,
  medicationToggleActiveSchema,
  medicationBulkUpdateSchema,
  medicationDateRangeSchema, // With date validation refinement
} from '@workspace/types/schemas';
```

## Exports

| Export Path | Description |
|-------------|-------------|
| `@workspace/types` | All types and constants |
| `@workspace/types/schemas` | Zod validation schemas |

## For PRD-2 (Backend Development)

When starting backend development:

1. **Import types** for API responses:
   ```typescript
   import type { User, ProfileWithStats } from '@workspace/types';
   ```

2. **Use schemas** for request validation:
   ```typescript
   import { profileUpdateSchema } from '@workspace/types/schemas';

   export async function updateProfile(request: Request) {
     const body = await request.json();
     const result = profileUpdateSchema.safeParse(body);

     if (!result.success) {
       return Response.json({ errors: result.error.flatten() }, { status: 400 });
     }

     // result.data is typed and validated
   }
   ```

3. **Reference data-model.md** for entity relationships and business rules.

## File Structure

```
packages/types/
├── package.json
├── tsconfig.json
├── README.md
└── src/
    ├── index.ts           # Barrel export
    ├── user.ts            # User types
    ├── profile.ts         # Profile types
    ├── records.ts         # Document, Imaging, Lab, Vital types
    ├── case-study.ts      # CaseStudy, Share types
    ├── medication.ts      # Medication types
    ├── subscription.ts    # Subscription, AiCredits, StorageUsage types
    ├── notification.ts    # Notification, ProcessingJob, AuditLog types
    └── schemas/
        ├── index.ts       # Schema barrel export
        ├── user.schema.ts
        ├── profile.schema.ts
        ├── records.schema.ts
        └── medication.schema.ts
```
