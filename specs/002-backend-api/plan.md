# Implementation Plan: Backend API for Halaty Health Records

**Branch**: `002-backend-api` | **Date**: 2026-01-30 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/002-backend-api/spec.md`

## Summary

Connect the existing Halaty UI (login, signup, dashboard) to real backend functionality using Next.js Server Actions and Supabase. Implement authentication flow, profile management, document upload/viewing, DICOM medical imaging viewer, and medications tracking. PRD-1 established the database foundation (20 tables, RLS policies, 5 storage buckets); this PRD makes the application functional.

**Technical Approach**:
- Server Actions for all authenticated operations (type-safe, simpler than API routes)
- Direct client uploads to Supabase Storage (RLS handles auth)
- DWV library for DICOM viewing (simpler MVP, migrate to Cornerstone3D later if needed)
- Middleware for route protection

## Technical Context

**Language/Version**: TypeScript 5.7.3, Node.js (Next.js runtime)
**Primary Dependencies**: Next.js 16, React 19, @supabase/ssr 0.6.1, @supabase/supabase-js 2.49.1, Zod 3.25, DWV 0.37.x
**Storage**: Supabase (PostgreSQL 17 + Storage buckets)
**Testing**: Manual verification (no automated tests per PRD scope)
**Target Platform**: Web (modern browsers), Vercel deployment
**Project Type**: Monorepo (Turborepo + pnpm workspaces)
**Performance Goals**: <3 min signup flow, <10s document upload feedback, <5s DICOM load
**Constraints**: 50MB max file upload, 100 concurrent users, session-based auth
**Scale/Scope**: Solo developer MVP, ~10 new files, 6 phases

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Real Data First | ✅ PASS | All implementations use Supabase queries, no mock data |
| II. Skills-Driven Development | ✅ PASS | Using Supabase skills, Next.js patterns, DICOM research |
| III. Thorough Implementation | ✅ PASS | Complete auth flow, full CRUD, proper error handling |
| IV. Environment Configuration | ✅ PASS | All keys in .env.example, no hardcoded secrets |
| V. Incremental Commits | ✅ PASS | 6 phases with commits after each |
| VI. Task Decomposition | ✅ PASS | Broken into auth, profile, documents, storage, imaging, medications |
| VII. Context Refresh | ✅ PASS | Read codebase structure before planning |
| VIII. Simplicity First | ✅ PASS | Server Actions over API routes, DWV over Cornerstone3D, no over-engineering |

**Gate Result**: PASSED - No violations requiring justification.

## Project Structure

### Documentation (this feature)

```text
specs/002-backend-api/
├── spec.md              # Feature specification
├── plan.md              # This file
├── research.md          # Phase 0: Technology decisions
├── data-model.md        # Phase 1: Entity relationships (references PRD-1 schema)
├── quickstart.md        # Phase 1: Developer setup guide
├── contracts/           # Phase 1: Server Action signatures
│   ├── auth.contract.ts
│   ├── profile.contract.ts
│   ├── documents.contract.ts
│   ├── imaging.contract.ts
│   └── medications.contract.ts
└── tasks.md             # Phase 2: Implementation tasks (via /speckit.tasks)
```

### Source Code (repository root)

```text
apps/web/
├── middleware.ts                      # NEW: Route protection
├── app/
│   ├── auth/
│   │   └── callback/route.ts          # NEW: Email confirmation handler
│   ├── dashboard/
│   │   ├── page.tsx                   # UPDATE: Real user data
│   │   ├── documents/
│   │   │   ├── page.tsx               # NEW: Documents list
│   │   │   └── [id]/page.tsx          # NEW: Document detail/viewer
│   │   ├── imaging/
│   │   │   ├── page.tsx               # NEW: Imaging studies list
│   │   │   └── [id]/page.tsx          # NEW: DICOM viewer page
│   │   └── medications/
│   │       └── page.tsx               # NEW: Medications list
│   ├── login/page.tsx                 # UPDATE: Connect to auth action
│   └── signup/page.tsx                # UPDATE: Connect to auth action
├── components/
│   ├── login-form.tsx                 # UPDATE: Add server action
│   ├── signup-form.tsx                # UPDATE: Add server action
│   ├── document-upload.tsx            # NEW: Direct Supabase upload
│   ├── document-viewer.tsx            # NEW: PDF/image viewer
│   ├── dicom-viewer.tsx               # NEW: DWV wrapper component
│   └── medication-form.tsx            # NEW: Add/edit medication
├── lib/
│   ├── actions/
│   │   ├── auth.ts                    # NEW: signUp, signIn, signOut, resetPassword
│   │   ├── profile.ts                 # NEW: create, update, switch, delete, uploadAvatar
│   │   ├── documents.ts               # NEW: create, update, delete
│   │   ├── imaging.ts                 # NEW: createStudy, uploadInstance, delete
│   │   └── medications.ts             # NEW: create, update, toggle, delete
│   └── queries/
│       ├── user.ts                    # NEW: getCurrentUser, getPreferences
│       ├── profile.ts                 # NEW: getProfiles, getProfile, getActive
│       ├── documents.ts               # NEW: getDocuments, getDocument
│       ├── imaging.ts                 # NEW: getStudies, getStudy
│       └── medications.ts             # NEW: getMedications, getMedication
└── hooks/
    └── use-upload.ts                  # NEW: Upload progress hook

packages/
├── supabase/src/storage/buckets.ts    # UPDATE: Fix userId → externalAuthId
└── types/src/schemas/
    └── auth.schema.ts                 # NEW: signUp, signIn, resetPassword schemas
```

**Structure Decision**: Monorepo with Next.js App Router. Server Actions in `lib/actions/`, query functions in `lib/queries/`. This follows Next.js 16 conventions and keeps backend logic colocated with the web app while sharing types/clients via workspace packages.

## Implementation Phases

### Phase 1: Auth Foundation (P1)
- Create middleware.ts for route protection
- Create auth server actions (signUp, signIn, signOut, resetPassword)
- Create auth callback route for email confirmation
- Create auth schemas in packages/types
- Connect login-form.tsx and signup-form.tsx to actions
- **Commit**: "feat(auth): implement authentication flow with email/password"

### Phase 2: User & Profile API (P1)
- Create user queries (getCurrentUser, getPreferences)
- Create profile queries (getProfiles, getProfile, getActiveProfile)
- Create profile actions (create, update, switch, delete, uploadAvatar)
- Update dashboard page to show real user data
- **Commit**: "feat(profile): implement profile management with switching"

### Phase 3: Documents API (P1)
- Create document queries (getDocuments, getDocument)
- Create document actions (create, update, delete)
- Create document-upload.tsx component with progress
- Create documents list page and detail page
- Create document-viewer.tsx for PDF/images
- **Commit**: "feat(documents): implement document upload and viewing"

### Phase 4: Storage Path Fix (P1)
- Update buckets.ts to use externalAuthId instead of userId
- Verify RLS policies align with path structure
- **Commit**: "fix(storage): align path helpers with RLS auth.uid()"

### Phase 5: Imaging API (P2)
- Install DWV package
- Create imaging queries (getStudies, getStudy)
- Create imaging actions (createStudy, uploadInstance, delete)
- Create dicom-viewer.tsx wrapper component
- Create imaging list page and viewer page
- **Commit**: "feat(imaging): implement DICOM upload and viewer"

### Phase 6: Medications API (P2)
- Create medication queries (getMedications, getMedication)
- Create medication actions (create, update, toggle, delete)
- Create medication-form.tsx component
- Create medications page
- **Commit**: "feat(medications): implement medication tracking"

## Dependencies to Add

```json
// apps/web/package.json additions
{
  "dependencies": {
    "dwv": "^0.37.0"
  }
}
```

## Complexity Tracking

> No violations - all implementations follow Constitution principles.

| Aspect | Decision | Rationale |
|--------|----------|-----------|
| Server Actions vs API Routes | Server Actions | Simpler, type-safe, Next.js 16 recommended pattern |
| DICOM Viewer | DWV | Simpler MVP, sufficient features, lighter bundle |
| Storage Upload | Direct to Supabase | RLS handles auth, avoids double-hop through API |
| Testing | Manual | PRD scope excludes automated tests, solo developer MVP |
