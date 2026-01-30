# Tasks: Backend API for Halaty Health Records

**Input**: Design documents from `/specs/002-backend-api/`
**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: Manual verification only (no automated tests per PRD scope)

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Monorepo**: `apps/web/` for Next.js app, `packages/` for shared code
- Server Actions: `apps/web/lib/actions/`
- Queries: `apps/web/lib/queries/`
- Components: `apps/web/components/`
- Pages: `apps/web/app/`
- Schemas: `packages/types/src/schemas/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and dependency installation

- [x] T001 Install DWV package: `pnpm add dwv --filter=web`
- [x] T002 [P] Create auth schemas in packages/types/src/schemas/auth.schema.ts
- [x] T003 [P] Verify Supabase local is running with migrations applied

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**CRITICAL**: No user story work can begin until this phase is complete

- [x] T004 Create middleware for route protection in apps/web/middleware.ts
- [x] T005 Create auth callback route handler in apps/web/app/auth/callback/route.ts
- [x] T006 [P] Fix storage path helpers to use externalAuthId in packages/supabase/src/storage/buckets.ts

**Checkpoint**: Foundation ready - user story implementation can now begin

---

## Phase 3: User Story 1 - Account Creation and Login (Priority: P1) MVP

**Goal**: Users can sign up with email/password, confirm email, log in, access dashboard, and log out

**Independent Test**: Create new account, confirm via Inbucket, login, verify dashboard shows user name, logout redirects to login

### Implementation for User Story 1

- [x] T007 [P] [US1] Create signUp server action in apps/web/lib/actions/auth.ts
- [x] T008 [P] [US1] Create signIn server action in apps/web/lib/actions/auth.ts
- [x] T009 [P] [US1] Create signOut server action in apps/web/lib/actions/auth.ts
- [x] T010 [US1] Connect signup-form.tsx to signUp action in apps/web/components/signup-form.tsx
- [x] T011 [US1] Connect login-form.tsx to signIn action in apps/web/components/login-form.tsx
- [x] T012 [US1] Add logout button with signOut action to dashboard layout or header
- [x] T013 [US1] Create getCurrentUser query in apps/web/lib/queries/user.ts
- [x] T014 [US1] Update dashboard page to fetch and display real user data in apps/web/app/dashboard/page.tsx

**Checkpoint**: User Story 1 complete - users can create accounts, log in, see their dashboard, and log out

---

## Phase 4: User Story 2 - Profile Management (Priority: P1)

**Goal**: Users can view profile, create family profiles, switch between profiles, edit profile details

**Independent Test**: Login, view profile details, create a family member profile, switch to it, verify dashboard context changes

### Implementation for User Story 2

- [x] T015 [P] [US2] Create getProfiles query in apps/web/lib/queries/profile.ts
- [x] T016 [P] [US2] Create getProfile query in apps/web/lib/queries/profile.ts
- [x] T017 [P] [US2] Create getActiveProfile query in apps/web/lib/queries/profile.ts
- [x] T018 [P] [US2] Create createProfile action in apps/web/lib/actions/profile.ts
- [x] T019 [P] [US2] Create updateProfile action in apps/web/lib/actions/profile.ts
- [x] T020 [P] [US2] Create deleteProfile action in apps/web/lib/actions/profile.ts
- [x] T021 [P] [US2] Create switchProfile action in apps/web/lib/actions/profile.ts
- [x] T022 [P] [US2] Create uploadAvatar action in apps/web/lib/actions/profile.ts
- [x] T023 [US2] Create profile switcher component (dropdown/modal) in apps/web/components/profile-switcher.tsx
- [x] T024 [US2] Create profile form component for add/edit in apps/web/components/profile-form.tsx
- [x] T025 [US2] Add profile management UI to dashboard in apps/web/app/dashboard/page.tsx
- [x] T026 [US2] Create checkProfileLimit query in apps/web/lib/queries/user.ts

**Checkpoint**: User Story 2 complete - users can manage profiles and switch between them

---

## Phase 5: User Story 3 - Document Upload and Viewing (Priority: P1)

**Goal**: Users can upload health documents (PDF, images), view documents list, view individual documents, edit metadata, delete documents

**Independent Test**: Upload a PDF, see it in list, click to view, edit title, delete it

### Implementation for User Story 3

- [x] T027 [P] [US3] Create getDocuments query in apps/web/lib/queries/documents.ts
- [x] T028 [P] [US3] Create getDocument query in apps/web/lib/queries/documents.ts
- [x] T029 [P] [US3] Create getDocumentStats query in apps/web/lib/queries/documents.ts
- [x] T029b [P] [US3] Create getDocumentSignedUrl query in apps/web/lib/queries/documents.ts (added)
- [x] T030 [P] [US3] Create createDocument action in apps/web/lib/actions/documents.ts
- [x] T031 [P] [US3] Create updateDocument action in apps/web/lib/actions/documents.ts
- [x] T032 [P] [US3] Create deleteDocument action in apps/web/lib/actions/documents.ts
- [ ] T033 [US3] Create useUpload hook for direct storage upload in apps/web/hooks/use-upload.ts
- [ ] T034 [US3] Create document-upload component with drag/drop and progress in apps/web/components/document-upload.tsx
- [ ] T035 [US3] Create document-viewer component for PDF/image display in apps/web/components/document-viewer.tsx
- [ ] T036 [US3] Create documents list page in apps/web/app/dashboard/documents/page.tsx
- [ ] T037 [US3] Create document detail page in apps/web/app/dashboard/documents/[id]/page.tsx

**Checkpoint**: User Story 3 complete - users can upload, view, edit, and delete documents

---

## Phase 6: User Story 4 - Medical Imaging Upload and DICOM Viewer (Priority: P2)

**Goal**: Users can upload DICOM files, create imaging study records, view studies list, view DICOM images with zoom/pan/window-level controls

**Independent Test**: Upload DICOM file with metadata, see study in list, open viewer, use zoom/pan controls

### Implementation for User Story 4

- [x] T038 [P] [US4] Create getImagingStudies query in apps/web/lib/queries/imaging.ts
- [x] T039 [P] [US4] Create getImagingStudy query (with series/instances) in apps/web/lib/queries/imaging.ts
- [x] T040 [P] [US4] Create getImagingStats query in apps/web/lib/queries/imaging.ts
- [x] T040b [P] [US4] Create getImagingSignedUrl query in apps/web/lib/queries/imaging.ts (added)
- [x] T041 [P] [US4] Create createImagingStudy action in apps/web/lib/actions/imaging.ts
- [x] T042 [P] [US4] Create uploadImagingInstance action in apps/web/lib/actions/imaging.ts
- [x] T043 [P] [US4] Create deleteImagingStudy action in apps/web/lib/actions/imaging.ts
- [x] T043b [US4] Create updateImagingStudy action in apps/web/lib/actions/imaging.ts (added)
- [ ] T044 [US4] Create DWV wrapper component in apps/web/components/dwv-component.tsx
- [ ] T045 [US4] Create dicom-viewer component with controls in apps/web/components/dicom-viewer.tsx
- [ ] T046 [US4] Create imaging studies list page in apps/web/app/dashboard/imaging/page.tsx
- [ ] T047 [US4] Create imaging viewer page in apps/web/app/dashboard/imaging/[id]/page.tsx
- [ ] T048 [US4] Setup DWV web workers in public/assets/ (if required by DWV)

**Checkpoint**: User Story 4 complete - users can upload and view medical imaging

---

## Phase 7: User Story 5 - Medications Tracking (Priority: P2)

**Goal**: Users can add medications with name/dosage/frequency, view list, toggle active status, edit, delete

**Independent Test**: Add medication with name and dosage, see it in list, toggle active status, edit details, delete it

### Implementation for User Story 5

- [x] T049 [P] [US5] Create getMedications query in apps/web/lib/queries/medications.ts
- [x] T050 [P] [US5] Create getMedication query in apps/web/lib/queries/medications.ts
- [x] T051 [P] [US5] Create getMedicationStats query in apps/web/lib/queries/medications.ts
- [x] T052 [P] [US5] Create createMedication action in apps/web/lib/actions/medications.ts
- [x] T053 [P] [US5] Create updateMedication action in apps/web/lib/actions/medications.ts
- [x] T054 [P] [US5] Create toggleMedicationActive action in apps/web/lib/actions/medications.ts
- [x] T055 [P] [US5] Create deleteMedication action in apps/web/lib/actions/medications.ts
- [x] T056 [P] [US5] Create uploadMedicationPhoto action in apps/web/lib/actions/medications.ts
- [ ] T057 [US5] Create medication-form component in apps/web/components/medication-form.tsx
- [ ] T058 [US5] Create medication-card component in apps/web/components/medication-card.tsx
- [ ] T059 [US5] Create medications page with list in apps/web/app/dashboard/medications/page.tsx

**Checkpoint**: User Story 5 complete - users can track medications

---

## Phase 8: User Story 6 - Password Reset (Priority: P3)

**Goal**: Users can request password reset email and set new password

**Independent Test**: Request reset for registered email, check Inbucket, click link, set new password, login with new password

### Implementation for User Story 6

- [x] T060 [US6] Create resetPassword action in apps/web/lib/actions/auth.ts
- [x] T061 [US6] Create updatePassword action in apps/web/lib/actions/auth.ts
- [ ] T062 [US6] Add forgot password link and form to login page in apps/web/app/login/page.tsx
- [ ] T063 [US6] Create reset password page for new password entry in apps/web/app/reset-password/page.tsx

**Checkpoint**: User Story 6 complete - users can reset forgotten passwords

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Final cleanup and improvements

- [x] T064 Run `pnpm build` to verify no type errors
- [ ] T065 [P] Add loading states (Suspense boundaries) to all pages (deferred to PRD-3 frontend)
- [ ] T066 [P] Add error boundaries to handle query/action failures gracefully (deferred to PRD-3 frontend)
- [ ] T067 Manual verification: Complete quickstart.md testing checklist
- [ ] T068 Commit: "feat(backend): complete PRD-2 backend API implementation"

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3-8)**: All depend on Foundational phase completion
  - US1-US3 (P1 priority) should complete before US4-US5 (P2)
  - US6 (P3) can be done last
- **Polish (Phase 9)**: Depends on all user stories being complete

### User Story Dependencies

- **User Story 1 (Auth)**: Can start after Foundational - No dependencies on other stories
- **User Story 2 (Profiles)**: Can start after US1 (needs auth context)
- **User Story 3 (Documents)**: Can start after US2 (needs active profile)
- **User Story 4 (Imaging)**: Can start after US2 (needs active profile)
- **User Story 5 (Medications)**: Can start after US2 (needs active profile)
- **User Story 6 (Password Reset)**: Can start after US1 (extends auth)

### Within Each User Story

- Queries can be created in parallel ([P] tasks)
- Actions can be created in parallel ([P] tasks)
- Components depend on actions/queries
- Pages depend on components
- Story complete before moving to next priority

### Parallel Opportunities

- T002, T003 can run in parallel (Setup phase)
- T004, T005, T006 - T004 must be first, then T005 and T006 can be parallel
- All queries within a story marked [P] can run in parallel
- All actions within a story marked [P] can run in parallel
- US3, US4, US5 can theoretically run in parallel after US2 completes

---

## Parallel Example: User Story 3 (Documents)

```bash
# Launch all queries for User Story 3 together:
Task: "Create getDocuments query in apps/web/lib/queries/documents.ts"
Task: "Create getDocument query in apps/web/lib/queries/documents.ts"
Task: "Create getDocumentStats query in apps/web/lib/queries/documents.ts"

# Launch all actions for User Story 3 together:
Task: "Create createDocument action in apps/web/lib/actions/documents.ts"
Task: "Create updateDocument action in apps/web/lib/actions/documents.ts"
Task: "Create deleteDocument action in apps/web/lib/actions/documents.ts"
```

---

## Implementation Strategy

### MVP First (User Stories 1-3 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL - blocks all stories)
3. Complete Phase 3: User Story 1 (Auth)
4. Complete Phase 4: User Story 2 (Profiles)
5. Complete Phase 5: User Story 3 (Documents)
6. **STOP and VALIDATE**: Test US1-3 independently
7. Deploy/demo if ready - this is functional MVP!

### Incremental Delivery

1. Complete Setup + Foundational -> Foundation ready
2. Add User Story 1 (Auth) -> Test -> Users can login (MVP foundation!)
3. Add User Story 2 (Profiles) -> Test -> Users can manage profiles
4. Add User Story 3 (Documents) -> Test -> Deploy/Demo (MVP!)
5. Add User Story 4 (Imaging) -> Test -> DICOM viewing works
6. Add User Story 5 (Medications) -> Test -> Medication tracking works
7. Add User Story 6 (Password Reset) -> Test -> Full feature complete
8. Polish phase -> Production ready

### Commit Strategy

Commit after each phase completion:
- Phase 1-2: "feat(api): setup middleware and auth callback"
- Phase 3: "feat(auth): implement authentication flow with email/password"
- Phase 4: "feat(profile): implement profile management with switching"
- Phase 5: "feat(documents): implement document upload and viewing"
- Phase 6: "feat(imaging): implement DICOM upload and viewer"
- Phase 7: "feat(medications): implement medication tracking"
- Phase 8: "feat(auth): add password reset flow"
- Phase 9: "chore: polish and finalize PRD-2"

---

## Summary

| Phase | Tasks | Parallelizable | User Story |
|-------|-------|----------------|------------|
| Setup | 3 | 2 | - |
| Foundational | 3 | 1 | - |
| US1: Auth | 8 | 3 | P1 |
| US2: Profiles | 12 | 8 | P1 |
| US3: Documents | 11 | 6 | P1 |
| US4: Imaging | 11 | 6 | P2 |
| US5: Medications | 11 | 8 | P2 |
| US6: Password Reset | 4 | 0 | P3 |
| Polish | 5 | 2 | - |
| **Total** | **68** | **36** | - |

**MVP Scope**: Phases 1-5 (37 tasks) delivers working auth, profiles, and documents.

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Manual verification via app (no automated tests per scope)
- Commit after each phase or logical group
- Stop at any checkpoint to validate story independently
