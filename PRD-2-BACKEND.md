# Halaty PRD-2: Backend API

## Overview

| PRD | Focus | Status |
|-----|-------|--------|
| **PRD-1** | Foundation & Database | COMPLETE |
| **PRD-2** | Backend API | THIS PRD |
| PRD-3 | Frontend Core | Deferred |
| PRD-4 | Features & Polish | Deferred |

**Goal**: Connect the existing UI to working backend functionality. Users can sign up, log in, manage profiles, upload documents, view DICOM imaging, and manage medications.

---

## 1. Current State (PRD-1 Complete)

- 20 database tables with RLS policies
- Supabase clients in `packages/supabase` (browser, server, admin)
- 5 storage buckets (avatars, documents, imaging, medications, thumbnails)
- Type system with Zod schemas in `packages/types`
- Auth hooks auto-create user/profile/subscription on signup
- UI pages exist (login, signup, dashboard) but **forms not connected**
- **No Server Actions or API routes exist**
- **No middleware.ts exists**

---

## 2. Architecture Decisions

### 2.1 Server Actions over API Routes
Use Next.js Server Actions for authenticated operations (simpler, type-safe).
API routes only for: webhooks and public share access.

### 2.2 Direct Storage Upload
Client uploads directly to Supabase Storage (RLS handles auth).
Server Action creates database record after upload success.

### 2.3 DICOM Viewer
Use open-source viewer library:
- **DWV** (`dwv`, `dwv-react`) - Simpler, faster to integrate
- **Cornerstone3D** (`@cornerstonejs/core`) - More features, production-grade

### 2.4 Storage Path Fix
Storage RLS uses `auth.uid()` for path matching.
Path helpers in `packages/supabase/src/storage/buckets.ts` must use `externalAuthId` (not internal `userId`).

---

## 3. MVP Scope

### Must Have
1. Auth flow (signup, login, logout, password reset) - email only
2. Middleware protecting dashboard routes
3. Profile viewing and switching
4. Document upload and listing
5. Imaging upload and DICOM viewer
6. Basic medications CRUD

### Defer to Post-MVP
- Case studies and sharing
- Background job processing (OCR, AI summaries)
- Polar.sh payment integration
- OAuth providers (Google, Apple)

---

## 4. New Files to Create

### 4.1 Auth System

```
apps/web/
├── middleware.ts                      # Route protection
├── app/auth/callback/route.ts         # Email confirmation handler
└── lib/actions/auth.ts                # signUp, signIn, signOut, resetPassword

packages/types/src/schemas/
└── auth.schema.ts                     # signUpSchema, signInSchema
```

**Auth Actions:**
```typescript
// apps/web/lib/actions/auth.ts
signUp(formData)       // Email/password signup
signIn(formData)       // Email/password login
signOut()              // Logout and redirect
resetPassword(email)   // Send reset email
```

### 4.2 User & Profile

```
apps/web/lib/
├── queries/
│   ├── user.ts        # getCurrentUser, getUserPreferences
│   └── profile.ts     # getProfiles, getProfile, getActiveProfile
└── actions/
    └── profile.ts     # createProfile, updateProfile, switchProfile, uploadAvatar
```

**Profile Actions:**
```typescript
// apps/web/lib/actions/profile.ts
createProfile(formData)           // Add family member (check limit)
updateProfile(id, formData)       // Edit profile
deleteProfile(id)                 // Remove family member
switchProfile(profileId)          // Set active profile
uploadAvatar(profileId, file)     // Upload avatar
```

### 4.3 Documents

```
apps/web/
├── lib/
│   ├── queries/documents.ts      # getDocuments, getDocument
│   └── actions/documents.ts      # createDocument, updateDocument, deleteDocument
├── components/document-upload.tsx
└── app/dashboard/documents/
    ├── page.tsx                  # Documents list
    └── [id]/page.tsx             # Document detail
```

**Document Actions:**
```typescript
// apps/web/lib/actions/documents.ts
createDocument(formData)          // Create record after file upload
updateDocument(id, formData)      // Edit metadata
deleteDocument(id)                // Delete file and record
```

### 4.4 Imaging (DICOM)

```
apps/web/
├── lib/
│   ├── queries/imaging.ts        # getImagingStudies, getImagingStudy
│   └── actions/imaging.ts        # createImagingStudy, uploadInstance, deleteStudy
├── components/dicom-viewer.tsx   # Wrapper around DWV or Cornerstone3D
└── app/dashboard/imaging/
    ├── page.tsx                  # Imaging studies list
    └── [id]/page.tsx             # DICOM viewer
```

**Imaging Actions:**
```typescript
// apps/web/lib/actions/imaging.ts
createImagingStudy(formData)                    // Create study record
uploadImagingInstance(studyId, seriesId, file)  // Upload DICOM file
deleteImagingStudy(id)                          // Delete study
```

**DICOM Viewer Component:**
```typescript
// apps/web/components/dicom-viewer.tsx
// - Load DICOM from Supabase Storage signed URLs
// - Zoom, pan, window/level controls
// - Series navigation
```

### 4.5 Medications

```
apps/web/
├── lib/
│   ├── queries/medications.ts
│   └── actions/medications.ts
└── app/dashboard/medications/page.tsx
```

**Medication Actions:**
```typescript
// apps/web/lib/actions/medications.ts
createMedication(formData)
updateMedication(id, formData)
toggleMedicationActive(id, isActive)
deleteMedication(id)
uploadMedicationPhoto(id, file)
```

---

## 5. Files to Update

### 5.1 Connect Auth Forms
```
apps/web/components/
├── login-form.tsx      # Add signIn action, error handling, pending state
└── signup-form.tsx     # Add signUp action, validation feedback
```

### 5.2 Dashboard with Real Data
```
apps/web/app/dashboard/page.tsx   # Fetch real user data, display active profile
```

### 5.3 Fix Storage Paths
```
packages/supabase/src/storage/buckets.ts   # Change userId → externalAuthId
```

---

## 6. Dependencies to Add

```json
// apps/web/package.json
{
  "dependencies": {
    "@workspace/supabase": "workspace:*",
    "@workspace/types": "workspace:*",
    "dwv": "^0.37.0"
  }
}
```

Alternative DICOM viewer (more features):
```json
{
  "dependencies": {
    "@cornerstonejs/core": "^4.0.0",
    "@cornerstonejs/dicom-image-loader": "^4.0.0",
    "dicom-parser": "^1.8.0"
  }
}
```

---

## 7. Middleware Configuration

```typescript
// apps/web/middleware.ts
import { createAuthMiddleware } from '@workspace/supabase/middleware';

export default createAuthMiddleware({
  protectedRoutes: ['/dashboard', '/settings'],
  publicRoutes: ['/', '/login', '/signup', '/s'],
  loginRoute: '/login',
});

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
```

---

## 8. Auth Callback Route

```typescript
// apps/web/app/auth/callback/route.ts
import { createServerClient } from '@workspace/supabase/server';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/dashboard';

  if (code) {
    const supabase = await createServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_error`);
}
```

---

## 9. Verification Checklist

- [ ] `pnpm build` - No type errors
- [ ] Sign up new user → user/profile/subscription auto-created
- [ ] Login → redirect to dashboard with real user data
- [ ] Upload document → file in storage + record in database
- [ ] View documents list → shows uploaded documents
- [ ] Upload DICOM → imaging study created
- [ ] Open DICOM viewer → displays imaging study
- [ ] Switch profile → active profile changes
- [ ] Add medication → appears in medications list
- [ ] Logout → redirect to login, dashboard protected

---

## 10. Environment Variables

Already configured in `apps/web/.env.local.example`:

```bash
# Required for PRD-2
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Deferred to post-MVP
OPENAI_API_KEY=          # For AI features
POLAR_API_KEY=           # For payments
POLAR_WEBHOOK_SECRET=    # For payment webhooks
```

---

## 11. Implementation Order

1. **Phase 1: Auth Foundation**
   - middleware.ts
   - auth.ts actions
   - auth/callback route
   - Connect login/signup forms

2. **Phase 2: User & Profile**
   - User queries
   - Profile queries and actions
   - Update dashboard with real data

3. **Phase 3: Documents**
   - Document queries and actions
   - Upload component
   - Documents pages

4. **Phase 4: Storage Path Fix**
   - Update buckets.ts path helpers

5. **Phase 5: Imaging**
   - Imaging queries and actions
   - DICOM viewer component
   - Imaging pages

6. **Phase 6: Medications**
   - Medication queries and actions
   - Medications page

---

## 12. Notes

- Email-only auth for MVP (OAuth deferred)
- No tests requested - manual verification via app
- Use speckit workflow (specify, plan, tasks, implement)
- Commit after each phase
- Solo developer - keep it simple (Constitution Principle VIII)
