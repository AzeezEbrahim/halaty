# Research: Backend API for Halaty Health Records

**Feature**: 002-backend-api
**Date**: 2026-01-30
**Status**: Complete

## Overview

This document captures technology decisions and research findings for PRD-2 Backend API implementation.

---

## 1. Server Actions vs API Routes

### Decision: Server Actions

### Rationale
- **Type Safety**: Server Actions provide end-to-end TypeScript types from form to database
- **Simplicity**: No need to define API routes, serialize/deserialize data, or manage fetch calls
- **Next.js 16 Pattern**: Server Actions are the recommended approach for mutations in App Router
- **Progressive Enhancement**: Forms work without JavaScript enabled
- **Colocation**: Actions live close to the components that use them

### Alternatives Considered
| Option | Pros | Cons | Rejected Because |
|--------|------|------|------------------|
| API Routes | Familiar REST pattern | Extra boilerplate, manual types | Over-engineering for solo MVP |
| tRPC | Type-safe RPC | Additional dependency, learning curve | Constitution VIII: Simplicity First |
| GraphQL | Flexible queries | Heavy setup, overkill for CRUD | Not needed for this scope |

### Implementation Pattern
```typescript
// lib/actions/auth.ts
'use server'

import { createServerClient } from '@workspace/supabase/server'
import { signUpSchema } from '@workspace/types/schemas/auth'
import { redirect } from 'next/navigation'

export async function signUp(formData: FormData) {
  const parsed = signUpSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })

  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors }
  }

  const supabase = await createServerClient()
  const { error } = await supabase.auth.signUp(parsed.data)

  if (error) {
    return { error: { _form: [error.message] } }
  }

  redirect('/login?message=check-email')
}
```

---

## 2. DICOM Viewer Library

### Decision: DWV (DICOM Web Viewer)

### Rationale
- **Simpler Integration**: Pure JavaScript, no complex WASM setup required
- **Lighter Bundle**: Zero-footprint design, minimal dependencies
- **Sufficient Features**: Supports zoom, pan, window/level (brightness/contrast)
- **Faster MVP**: Can be integrated in hours, not days
- **Migration Path**: Can upgrade to Cornerstone3D later if advanced features needed

### Alternatives Considered
| Option | Pros | Cons | Rejected Because |
|--------|------|------|------------------|
| Cornerstone3D | Production-grade, volume rendering | Complex setup, beta version, overkill | Constitution VIII: Simplicity First |
| OHIF Viewer | Full-featured medical platform | Massive bundle, enterprise-level | Way beyond MVP needs |
| U-DICOM Viewer | Very simple | Fewer features | Less mature ecosystem |

### Implementation Pattern
```typescript
// components/dicom-viewer.tsx
'use client'

import dynamic from 'next/dynamic'

const DWVComponent = dynamic(() => import('./dwv-component'), {
  ssr: false,
  loading: () => <div className="animate-pulse bg-muted h-96" />
})

export function DicomViewer({ fileUrl }: { fileUrl: string }) {
  return <DWVComponent fileUrl={fileUrl} />
}
```

### Setup Requirements
1. Install `dwv` package
2. Place DWV web workers in `public/assets/` (for DICOM parsing)
3. Use dynamic import with `ssr: false` (canvas-based, needs browser APIs)
4. Configure Supabase Storage CORS for signed URL access

---

## 3. File Upload Strategy

### Decision: Direct Upload to Supabase Storage

### Rationale
- **No Double-Hop**: Files go directly to storage, not through API server
- **RLS Protection**: Supabase RLS policies enforce user ownership via `auth.uid()`
- **Progress Tracking**: Browser's `XMLHttpRequest` or fetch provides upload progress
- **Simpler Server**: Server Action only creates database record after upload succeeds

### Flow
```
1. Client: Get signed upload URL (Server Action)
2. Client: Upload file directly to Supabase Storage
3. Client: On success, call Server Action to create DB record
4. Server: Verify file exists in storage, create document/imaging record
```

### Implementation Pattern
```typescript
// hooks/use-upload.ts
export function useUpload(bucket: string) {
  const [progress, setProgress] = useState(0)
  const [uploading, setUploading] = useState(false)

  const upload = async (file: File, path: string) => {
    setUploading(true)
    const supabase = createBrowserClient()

    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, file, {
        onUploadProgress: (e) => setProgress((e.loaded / e.total) * 100)
      })

    setUploading(false)
    return { error }
  }

  return { upload, progress, uploading }
}
```

---

## 4. Storage Path Structure

### Decision: Use `externalAuthId` (auth.uid()) in paths

### Rationale
- **RLS Alignment**: Storage RLS policies use `auth.uid()` for path matching
- **Consistency**: All storage paths start with the Supabase auth user ID
- **Security**: Ensures only the authenticated user can access their files

### Path Patterns
| Bucket | Pattern | Example |
|--------|---------|---------|
| avatars | `{authId}/avatar.{ext}` | `abc123/avatar.jpg` |
| documents | `{authId}/{profileId}/{docId}.{ext}` | `abc123/prof1/doc1.pdf` |
| imaging | `{authId}/{profileId}/{studyId}/{seriesId}/{instanceId}.dcm` | `abc123/prof1/study1/series1/img1.dcm` |
| medications | `{authId}/{profileId}/{medId}.{ext}` | `abc123/prof1/med1.jpg` |
| thumbnails | `{authId}/{profileId}/thumbnails/{type}/{id}.{ext}` | `abc123/prof1/thumbnails/document/doc1.jpg` |

### Current Issue
The existing `buckets.ts` uses `userId` parameter which refers to the internal `users.id`. This must be changed to `externalAuthId` (the Supabase `auth.users.id`) to match RLS policies.

---

## 5. Middleware Pattern

### Decision: Use existing `createAuthMiddleware` from @workspace/supabase

### Rationale
- **Already Implemented**: PRD-1 created the middleware helper in packages/supabase
- **Configurable**: Supports protected routes, public routes, login redirect
- **Session Refresh**: Automatically refreshes auth tokens

### Configuration
```typescript
// apps/web/middleware.ts
import { createAuthMiddleware } from '@workspace/supabase/middleware'

export default createAuthMiddleware({
  protectedRoutes: ['/dashboard', '/settings'],
  publicRoutes: ['/', '/login', '/signup', '/s'],
  loginRoute: '/login',
})

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)'],
}
```

---

## 6. Auth Callback Flow

### Decision: Dedicated route handler at `/auth/callback`

### Rationale
- **Email Confirmation**: Supabase sends users to callback URL with auth code
- **Session Exchange**: Server exchanges code for session, sets cookies
- **Redirect**: User lands on dashboard with active session

### Flow
```
1. User clicks email confirmation link
2. Supabase redirects to /auth/callback?code=xxx
3. Route handler exchanges code for session
4. Session cookies set
5. Redirect to /dashboard (or original destination)
```

---

## 7. Form Validation Strategy

### Decision: Zod schemas shared between client and server

### Rationale
- **Single Source of Truth**: Same schema validates on both client and server
- **Type Inference**: TypeScript types derived from Zod schemas
- **Error Messages**: Consistent error format from validation failures

### Pattern
```typescript
// packages/types/src/schemas/auth.schema.ts
import { z } from 'zod'

export const signUpSchema = z.object({
  email: z.string().email('Valid email required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
})

export type SignUpInput = z.infer<typeof signUpSchema>
```

---

## 8. Profile Switching

### Decision: Store active profile ID in users table + cookie

### Rationale
- **Persistence**: Active profile persists across sessions (stored in DB)
- **Fast Access**: Cookie provides quick access without DB query on every request
- **Sync**: Server Action updates both DB and cookie when switching

### Implementation
- `users.active_profile_id` stores the current active profile (already in PRD-1 schema)
- Cookie `halaty-active-profile` mirrors the value for quick middleware/client access
- Profile switch action updates both simultaneously

---

## 9. Error Handling Pattern

### Decision: Structured error responses from Server Actions

### Rationale
- **Consistent Format**: All actions return `{ success, data?, error? }`
- **Field Errors**: Validation errors mapped to specific fields
- **Form Errors**: General errors (auth failures, server errors) in `_form` key

### Pattern
```typescript
type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: { [key: string]: string[] } }

// Usage in component
const result = await signUp(formData)
if (!result.success) {
  if (result.error.email) setEmailError(result.error.email[0])
  if (result.error._form) setFormError(result.error._form[0])
}
```

---

## 10. Database Queries vs Direct Supabase Calls

### Decision: Thin query wrappers in `lib/queries/`

### Rationale
- **Reusability**: Same queries used across pages and components
- **Type Safety**: Return typed data, handle nulls consistently
- **Error Handling**: Centralized error handling and logging
- **Caching**: Easy to add caching layer later if needed

### Pattern
```typescript
// lib/queries/profile.ts
import { createServerClient } from '@workspace/supabase/server'
import type { Profile } from '@workspace/types'

export async function getProfiles(): Promise<Profile[]> {
  const supabase = await createServerClient()
  const { data: user } = await supabase.auth.getUser()

  if (!user.user) return []

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', user.user.id)
    .order('display_order')

  if (error) throw error
  return data ?? []
}
```

---

## Summary

| Decision | Choice | Key Reason |
|----------|--------|------------|
| API Pattern | Server Actions | Type-safe, Next.js 16 recommended |
| DICOM Viewer | DWV | Simpler MVP, sufficient features |
| File Upload | Direct to Supabase | No double-hop, RLS protection |
| Storage Paths | Use externalAuthId | Aligns with RLS auth.uid() |
| Middleware | createAuthMiddleware | Already implemented in PRD-1 |
| Validation | Zod schemas | Shared client/server validation |
| Error Handling | Structured responses | Consistent { success, data/error } |
| Queries | Thin wrappers | Reusable, typed, centralized |

All decisions prioritize **simplicity** (Constitution VIII) while maintaining **thorough implementation** (Constitution III).
