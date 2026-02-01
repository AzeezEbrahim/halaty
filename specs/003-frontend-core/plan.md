# Implementation Plan: Frontend Core

**Branch**: `003-frontend-core` | **Date**: 2026-01-30 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/003-frontend-core/spec.md`

## Summary

Build the complete frontend experience for Halaty health records app. This includes creating pages for documents (upload, list, view), imaging with DICOM viewer, medications, family profile management, settings, and password reset flow. The backend APIs are complete (PRD-2); this focuses on user-facing UI using existing Server Actions and Queries.

**Technical Approach**: Use React Server Components for data fetching, Client Components for interactivity, existing shadcn/ui components, and established patterns from login-form.tsx and profile-form.tsx. File uploads use client-side upload to Supabase Storage with Server Actions for database records.

## Reference Alignment

Cross-checked against `/frontend-ref/*.json` specification files:

| Ref Feature | PRD-3 Status | Notes |
|-------------|--------------|-------|
| Grid/List view toggle | ✅ IN SCOPE | Added to Documents, Imaging, Medications |
| DICOM invert + cine | ✅ IN SCOPE | Added to viewer toolbar |
| Breadcrumbs | ⏳ DEFERRED | Nice-to-have, not in spec |
| Case Studies | ❌ OUT OF SCOPE | Deferred to PRD-4 |
| Shares | ❌ OUT OF SCOPE | Deferred to PRD-4 |
| Global Search | ❌ OUT OF SCOPE | Deferred to PRD-4 |
| Notifications | ❌ OUT OF SCOPE | Deferred to PRD-4 |
| RTL/Arabic | ❌ OUT OF SCOPE | Deferred to PRD-4 |
| Subscription page | ❌ OUT OF SCOPE | Deferred to PRD-4 |
| Security settings | ❌ OUT OF SCOPE | Deferred to PRD-4 |
| AI Analysis panels | ❌ OUT OF SCOPE | Deferred to PRD-4 |

## Technical Context

**Language/Version**: TypeScript 5.7.3, Next.js 16, React 19
**Primary Dependencies**: @workspace/ui (shadcn/ui), @workspace/supabase, @tabler/icons-react, next-themes, sonner, DWV 0.37.x (DICOM viewer), react-pdf
**Storage**: Supabase Storage (buckets: documents, imaging, avatars, medications) + PostgreSQL via Supabase
**Testing**: Manual verification via app (no automated tests per PRD)
**Target Platform**: Web browsers (desktop + mobile 375px+)
**Project Type**: Monorepo web application (Turborepo)
**Performance Goals**: Page load <3s, theme change <100ms, file upload progress visible, DICOM viewer <5s for <50MB studies
**Constraints**: Mobile responsive (375px+), dark theme default, all data must be real (no mocks per constitution)
**Scale/Scope**: ~15 new pages/routes, ~25 new components, 44 functional requirements

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Real Data First | ✅ PASS | All pages use existing queries/actions - no mock data |
| II. Skills-Driven Development | ✅ PASS | Using frontend-design, shadcn-ui skills |
| III. Thorough Implementation | ✅ PASS | Complete pages with loading states, error handling, edge cases |
| IV. Environment Configuration | ✅ PASS | No new env vars needed - using existing Supabase config |
| V. Incremental Commits | ✅ PASS | Plan breaks work into phases with commit points |
| VI. Task Decomposition | ✅ PASS | Will generate granular tasks in tasks.md |
| VII. Context Refresh | ✅ PASS | Read existing codebase before planning |
| VIII. Simplicity First | ✅ PASS | Using existing patterns, no over-engineering |

**Gate Status**: PASSED - Proceeding to Phase 0

## Project Structure

### Documentation (this feature)

```text
specs/003-frontend-core/
├── plan.md              # This file
├── research.md          # Phase 0: Library decisions, patterns
├── data-model.md        # Phase 1: Entity relationships (frontend view)
├── quickstart.md        # Phase 1: Development setup
├── contracts/           # Phase 1: Component interfaces
│   ├── pages.md         # Page component contracts
│   └── components.md    # Shared component contracts
└── tasks.md             # Phase 2: Implementation tasks
```

### Source Code (repository root)

```text
apps/web/
├── app/
│   ├── dashboard/
│   │   ├── layout.tsx              # EXTRACT: Shared dashboard layout
│   │   ├── page.tsx                # UPDATE: Dashboard content only
│   │   ├── loading.tsx             # NEW: Dashboard skeleton
│   │   ├── documents/
│   │   │   ├── page.tsx            # NEW: Documents list
│   │   │   ├── loading.tsx         # NEW: Documents skeleton
│   │   │   └── [id]/
│   │   │       ├── page.tsx        # NEW: Document detail/viewer
│   │   │       └── loading.tsx     # NEW: Detail skeleton
│   │   ├── imaging/
│   │   │   ├── page.tsx            # NEW: Imaging list
│   │   │   ├── loading.tsx         # NEW: Imaging skeleton
│   │   │   └── [id]/
│   │   │       ├── page.tsx        # NEW: DICOM viewer
│   │   │       └── loading.tsx     # NEW: Viewer skeleton
│   │   ├── medications/
│   │   │   ├── page.tsx            # NEW: Medications list
│   │   │   └── loading.tsx         # NEW: Medications skeleton
│   │   └── family/
│   │       ├── page.tsx            # NEW: Family profiles
│   │       └── loading.tsx         # NEW: Family skeleton
│   ├── settings/
│   │   ├── layout.tsx              # NEW: Settings layout with nav
│   │   ├── page.tsx                # NEW: Redirect to profile
│   │   ├── profile/
│   │   │   └── page.tsx            # NEW: Profile settings
│   │   └── preferences/
│   │       └── page.tsx            # NEW: Theme preferences
│   ├── forgot-password/
│   │   └── page.tsx                # NEW: Request reset
│   └── reset-password/
│       └── page.tsx                # NEW: Set new password
├── components/
│   ├── documents/
│   │   ├── document-upload-dialog.tsx  # NEW
│   │   ├── document-card.tsx           # NEW
│   │   ├── document-filters.tsx        # NEW
│   │   ├── document-viewer.tsx         # NEW
│   │   ├── document-form.tsx           # NEW
│   │   └── documents-list.tsx          # NEW: Grid/List view container
│   ├── imaging/
│   │   ├── imaging-upload-dialog.tsx   # NEW
│   │   ├── imaging-card.tsx            # NEW
│   │   ├── imaging-filters.tsx         # NEW
│   │   ├── dicom-viewer.tsx            # NEW
│   │   ├── dicom-toolbar.tsx           # NEW: zoom, pan, w/l, invert, cine, reset
│   │   └── imaging-list.tsx            # NEW: Grid/List view container
│   ├── medications/
│   │   ├── medication-dialog.tsx       # NEW
│   │   ├── medication-card.tsx         # NEW
│   │   ├── medication-filters.tsx      # NEW
│   │   ├── medication-photo-upload.tsx # NEW
│   │   └── medications-list.tsx        # NEW: Grid/List view container
│   ├── family/
│   │   ├── profile-card.tsx            # NEW
│   │   ├── avatar-upload.tsx           # NEW
│   │   └── avatar-picker.tsx           # NEW
│   ├── settings/
│   │   ├── settings-nav.tsx            # NEW
│   │   ├── profile-settings-form.tsx   # NEW
│   │   └── preferences-form.tsx        # NEW
│   ├── theme-toggle.tsx                # NEW
│   ├── view-toggle.tsx                 # NEW: Grid/List view switcher
│   ├── empty-state.tsx                 # NEW
│   └── file-upload-progress.tsx        # NEW
└── lib/
    └── utils/
        └── file-upload.ts              # NEW: Client upload helpers
```

**Structure Decision**: Using existing Turborepo monorepo structure with apps/web for Next.js app and packages/ui for shared shadcn/ui components. All new code goes into apps/web following established patterns.

## Implementation Phases

### Phase 1: Dashboard Layout & Theme (Foundation)
1. Extract dashboard layout from page.tsx to layout.tsx
2. Add next-themes provider and theme-toggle component
3. Add sonner toaster for notifications
4. Update root layout with providers
5. Create loading skeletons for dashboard

### Phase 2: Password Reset & Auth Polish
1. Create forgot-password page
2. Create reset-password page
3. Connect to existing auth actions

### Phase 3: Dashboard Content
1. Update dashboard page with quick action cards
2. Add recent documents section
3. Add recent imaging section
4. Create empty state component

### Phase 4: Documents Feature
1. Create documents list page with filters
2. Create document upload dialog with progress
3. Create document card component
4. Create document detail page with viewer
5. Create document edit form

### Phase 5: Imaging Feature
1. Create imaging list page with filters
2. Create imaging upload dialog (multi-file)
3. Create imaging card component
4. Integrate DWV for DICOM viewing
5. Create dicom-viewer component with toolbar

### Phase 6: Medications Feature
1. Create medications list page
2. Create medication dialog (create/edit)
3. Create medication card with toggle
4. Create medication photo upload

### Phase 7: Family Profiles
1. Create family page with profile cards
2. Create/update profile dialog (extends existing)
3. Create avatar upload component
4. Create avatar color picker

### Phase 8: Settings
1. Create settings layout with navigation
2. Create profile settings page
3. Create preferences page with theme

## Complexity Tracking

> No violations identified - all implementations follow existing patterns.

| Decision | Rationale |
|----------|-----------|
| Use DWV for DICOM | Spec assumption, simple integration, adequate for MVP |
| Client-side file upload | Existing pattern in profile-form, supports progress |
| Sheet modals for forms | Existing pattern in profile-form.tsx |
| Server Components for pages | Next.js 16 best practice, existing pattern |

## Post-Design Constitution Re-Check

*Re-evaluated after Phase 1 design completion*

| Principle | Status | Post-Design Notes |
|-----------|--------|-------------------|
| I. Real Data First | ✅ PASS | All contracts use existing queries/actions |
| II. Skills-Driven | ✅ PASS | frontend-design + shadcn-ui skills loaded |
| III. Thorough | ✅ PASS | Contracts include loading, error, empty states |
| IV. Environment | ✅ PASS | Only dwv, sonner deps needed |
| V. Incremental | ✅ PASS | 8 phases with clear commit points |
| VI. Decomposition | ✅ PASS | Ready for /speckit.tasks generation |
| VII. Context Refresh | ✅ PASS | Explored codebase before planning |
| VIII. Simplicity | ✅ PASS | Reusing existing patterns throughout |

**Final Gate Status**: PASSED - Ready for task generation
