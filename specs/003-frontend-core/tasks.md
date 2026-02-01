# Tasks: Frontend Core

**Input**: Design documents from `/specs/003-frontend-core/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Not requested in feature specification - no test tasks included.

**Organization**: Tasks grouped by user story to enable independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2)
- Exact file paths included in descriptions

## Path Conventions

- **Web app**: `apps/web/` (Next.js 16)
- **UI package**: `packages/ui/` (shadcn/ui components)
- **Supabase**: `packages/supabase/` (queries, actions)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies installation and core utilities

- [x] T001 Install dependencies: `pnpm add next-themes dwv sonner --filter web`
- [x] T002 [P] Create ThemeProvider wrapper in `apps/web/components/providers/theme-provider.tsx`
- [x] T003 [P] Create file upload utility with progress tracking in `apps/web/lib/utils/file-upload.ts`
- [x] T004 [P] Create EmptyState shared component in `apps/web/components/empty-state.tsx`
- [x] T005 [P] Create ViewToggle shared component (Grid/List) in `apps/web/components/view-toggle.tsx`
- [x] T006 [P] Create FileUploadProgress shared component in `apps/web/components/file-upload-progress.tsx`
- [x] T007 [P] Create ThemeToggle component (Dark/Light/System dropdown) in `apps/web/components/theme-toggle.tsx`
- [x] T008 Update root layout with ThemeProvider and Sonner Toaster in `apps/web/app/layout.tsx`

---

## Phase 2: Foundational (Dashboard Layout & Theme)

**Purpose**: Shared layout infrastructure that ALL authenticated pages depend on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T009 Extract dashboard layout from page to `apps/web/app/dashboard/layout.tsx` (sidebar, header, providers)
- [x] T010 Update `apps/web/app/dashboard/page.tsx` to render only page content (remove layout markup)
- [x] T011 [P] Create dashboard loading skeleton in `apps/web/app/dashboard/loading.tsx`
- [x] T012 Add ThemeToggle to dashboard header in `apps/web/components/dashboard-header.tsx`
- [x] T013 Verify theme toggle works (dark/light/system) across all pages

**Checkpoint**: Dashboard layout and theme system ready - user story implementation can begin

---

## Phase 3: User Story 1 - Upload and View Medical Documents (Priority: P1) 🎯 MVP

**Goal**: Users can upload PDF/JPG/PNG documents, view them in a list, open detail view, edit metadata, and delete

**Independent Test**: Complete document lifecycle with real data - upload file, see in list, view detail, edit title, delete

### Documents Page & List

- [x] T014 [P] [US1] Create DocumentCard component in `apps/web/components/documents/document-card.tsx`
- [x] T015 [P] [US1] Create DocumentFilters component in `apps/web/components/documents/document-filters.tsx`
- [x] T016 [P] [US1] Create DocumentsList component (grid/list view) in `apps/web/components/documents/documents-list.tsx`
- [x] T017 [US1] Create documents list page in `apps/web/app/dashboard/documents/page.tsx`
- [x] T018 [P] [US1] Create documents loading skeleton in `apps/web/app/dashboard/documents/loading.tsx`

### Document Upload

- [x] T019 [US1] Create DocumentUploadDialog component in `apps/web/components/documents/document-upload-dialog.tsx` (file input, form fields, progress, validation)

### Document Detail & Viewer

- [x] T020 [P] [US1] Create DocumentViewer component in `apps/web/components/documents/document-viewer.tsx` (iframe for PDF, img for images)
- [x] T021 [P] [US1] Create DocumentForm component in `apps/web/components/documents/document-form.tsx` (edit metadata)
- [x] T022 [US1] Create document detail page in `apps/web/app/dashboard/documents/[id]/page.tsx` (viewer, metadata, edit/delete)
- [x] T023 [P] [US1] Create document detail loading skeleton in `apps/web/app/dashboard/documents/[id]/loading.tsx`

### Sidebar Navigation

- [x] T024 [US1] Add "My Records" nav group with Documents sub-item to sidebar in `apps/web/components/app-sidebar.tsx`

**Checkpoint**: User Story 1 complete - users can upload, list, view, edit, delete documents

---

## Phase 4: User Story 2 - View Medical Imaging with DICOM Viewer (Priority: P1)

**Goal**: Users can upload DICOM files, see studies in list, view with DICOM viewer (zoom, pan, window/level, invert, cine, scroll slices)

**Independent Test**: Upload DICOM files, see study in list with metadata, open viewer, use zoom/pan/window-level/invert/cine/reset controls

### Imaging Page & List

- [x] T025 [P] [US2] Create ImagingCard component in `apps/web/components/imaging/imaging-card.tsx`
- [x] T026 [P] [US2] Create ImagingFilters component in `apps/web/components/imaging/imaging-filters.tsx`
- [x] T027 [P] [US2] Create ImagingList component (grid/list view) in `apps/web/components/imaging/imaging-list.tsx`
- [x] T028 [US2] Create imaging list page in `apps/web/app/dashboard/imaging/page.tsx`
- [x] T029 [P] [US2] Create imaging loading skeleton in `apps/web/app/dashboard/imaging/loading.tsx`

### Imaging Upload

- [x] T030 [US2] Create ImagingUploadDialog component in `apps/web/components/imaging/imaging-upload-dialog.tsx` (multi-file DICOM upload with progress)

### DICOM Viewer

- [x] T031 [P] [US2] Create DicomToolbar component in `apps/web/components/imaging/dicom-toolbar.tsx` (zoom, pan, window/level, invert, cine play/pause, reset)
- [x] T032 [US2] Create DicomViewer component in `apps/web/components/imaging/dicom-viewer.tsx` (DWV wrapper, dynamic import, no SSR)
- [x] T033 [US2] Create imaging detail/viewer page in `apps/web/app/dashboard/imaging/[id]/page.tsx`
- [x] T034 [P] [US2] Create imaging detail loading skeleton in `apps/web/app/dashboard/imaging/[id]/loading.tsx`

### Sidebar Navigation

- [x] T035 [US2] Add Imaging sub-item under "My Records" in sidebar in `apps/web/components/app-sidebar.tsx`

**Checkpoint**: User Story 2 complete - users can upload DICOM, list studies, view in DICOM viewer with full toolbar

---

## Phase 5: User Story 3 - Manage Medications (Priority: P2)

**Goal**: Users can create medications with name/dosage/frequency, view in list, toggle active/inactive, upload photo

**Independent Test**: Add medication, see in list, toggle active status, upload photo, edit, delete

### Medications Page & List

- [x] T036 [P] [US3] Create MedicationCard component in `apps/web/components/medications/medication-card.tsx`
- [x] T037 [P] [US3] Create MedicationFilters component in `apps/web/components/medications/medication-filters.tsx`
- [x] T038 [P] [US3] Create MedicationsList component (grid/list view) in `apps/web/components/medications/medications-list.tsx`
- [x] T039 [US3] Create medications list page in `apps/web/app/dashboard/medications/page.tsx`
- [x] T040 [P] [US3] Create medications loading skeleton in `apps/web/app/dashboard/medications/loading.tsx`

### Medication Dialog & Photo

- [x] T041 [P] [US3] Create MedicationPhotoUpload component in `apps/web/components/medications/medication-photo-upload.tsx`
- [x] T042 [US3] Create MedicationDialog component in `apps/web/components/medications/medication-dialog.tsx` (create/edit form)

### Sidebar Navigation

- [x] T043 [US3] Add Medications nav item to sidebar in `apps/web/components/app-sidebar.tsx`

**Checkpoint**: User Story 3 complete - users can manage medications with full CRUD + photo

---

## Phase 6: User Story 4 - Manage Family Profiles (Priority: P2)

**Goal**: Users can create family member profiles, view all profiles, switch between profiles, upload avatars or select color

**Independent Test**: Create family member, see in profile list, switch to that profile, verify records scoped to profile

### Family Page & Components

- [x] T044 [P] [US4] Create ProfileCard component in `apps/web/components/family/profile-card.tsx`
- [x] T045 [P] [US4] Create AvatarUpload component in `apps/web/components/family/avatar-upload.tsx`
- [x] T046 [P] [US4] Create AvatarPicker component in `apps/web/components/family/avatar-picker.tsx` (color selection for initials)
- [x] T047 [US4] Create family profiles page in `apps/web/app/dashboard/family/page.tsx`
- [x] T048 [P] [US4] Create family loading skeleton in `apps/web/app/dashboard/family/loading.tsx`

### Profile Form Enhancement

- [x] T049 [US4] Update ProfileForm with AvatarUpload and AvatarPicker in `apps/web/components/family/profile-dialog.tsx`

### Sidebar Navigation

- [x] T050 [US4] Add Family nav item to sidebar in `apps/web/components/app-sidebar.tsx`

**Checkpoint**: User Story 4 complete - users can manage family profiles with avatars

---

## Phase 7: User Story 5 - Dashboard Quick Actions and Recent Items (Priority: P2)

**Goal**: Dashboard shows quick actions (upload doc, imaging, add med) and recent items from active profile

**Independent Test**: Dashboard loads with real data, quick actions work, recent items show actual records

### Dashboard Components

- [x] T051 [P] [US5] Create QuickActionCard component in `apps/web/components/dashboard/quick-action-card.tsx`
- [x] T052 [P] [US5] Create RecentDocumentsList component in `apps/web/components/dashboard/recent-documents-list.tsx`
- [x] T053 [P] [US5] Create RecentImagingList component in `apps/web/components/dashboard/recent-imaging-list.tsx`
- [x] T054 [US5] Update dashboard page with quick actions and recent items in `apps/web/app/dashboard/page.tsx`

**Checkpoint**: User Story 5 complete - dashboard provides quick access and recent activity

---

## Phase 8: User Story 6 - Account Settings and Preferences (Priority: P3)

**Goal**: Settings pages for profile info (medical demographics) and password reset flow

**Independent Test**: Navigate to settings, update allergies/conditions, complete password reset flow

### Settings Layout & Navigation

- [x] T055 [P] [US6] Create SettingsNav component in `apps/web/components/settings/settings-nav.tsx`
- [x] T056 [US6] Create settings layout in `apps/web/app/settings/layout.tsx`
- [x] T057 [US6] Create settings index redirect in `apps/web/app/settings/page.tsx` (redirect to /settings/profile)

### Profile Settings

- [x] T058 [P] [US6] Create ProfileSettingsForm component in `apps/web/components/settings/profile-settings-form.tsx` (allergies, conditions, healthcare notes)
- [x] T059 [US6] Create profile settings page in `apps/web/app/settings/profile/page.tsx`

### Password Reset Flow

- [x] T060 [P] [US6] Create ForgotPasswordForm component in `apps/web/components/auth/forgot-password-form.tsx`
- [x] T061 [P] [US6] Create ResetPasswordForm component in `apps/web/components/auth/reset-password-form.tsx`
- [x] T062 [US6] Create forgot password page in `apps/web/app/forgot-password/page.tsx`
- [x] T063 [US6] Create reset password page in `apps/web/app/reset-password/page.tsx`

### Sidebar Navigation

- [x] T064 [US6] Add Settings to sidebar bottom section dropdown in `apps/web/components/app-sidebar.tsx`

**Checkpoint**: User Story 6 complete - settings and password reset functional

---

## Phase 9: User Story 7 - Theme Toggle (Priority: P3)

**Goal**: Theme toggle accessible from navbar/header with Dark/Light/System options, persists across sessions

**Independent Test**: Toggle theme, verify immediate change, reload page, verify persistence

### Preferences Page

- [x] T065 [P] [US7] Create PreferencesForm component in `apps/web/components/settings/preferences-form.tsx` (theme selector)
- [x] T066 [US7] Create preferences settings page in `apps/web/app/settings/preferences/page.tsx`

### Validation

- [x] T067 [US7] Verify ThemeToggle in header works across all pages (already added in Phase 2)
- [x] T068 [US7] Verify theme persists in localStorage and survives browser refresh
- [x] T069 [US7] Verify system preference detection works correctly

**Checkpoint**: User Story 7 complete - theme toggle works across app with persistence

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Final refinements and validation

- [x] T070 [P] Add AlertDialog component to packages/ui for delete confirmations
- [x] T071 [P] Ensure all list pages handle empty states with EmptyState component
- [x] T072 [P] Ensure all file uploads show progress with FileUploadProgress component
- [x] T073 [P] Ensure all actions show toast notifications (success/error) via Sonner
- [x] T074 Verify mobile responsiveness (375px+) across all pages
- [x] T075 Run through quickstart.md validation checklist
- [x] T076 Final code cleanup and unused import removal

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies - can start immediately
- **Phase 2 (Foundational)**: Depends on Phase 1 - BLOCKS all user stories
- **Phases 3-9 (User Stories)**: All depend on Phase 2 completion
  - US1 & US2 (P1): Can start in parallel after Phase 2
  - US3 & US4 & US5 (P2): Can start in parallel after Phase 2
  - US6 & US7 (P3): Can start in parallel after Phase 2
- **Phase 10 (Polish)**: Depends on all user stories being complete

### User Story Dependencies

- **US1 (Documents)**: No dependencies on other stories - fully independent
- **US2 (Imaging)**: No dependencies on other stories - fully independent
- **US3 (Medications)**: No dependencies on other stories - fully independent
- **US4 (Family Profiles)**: No dependencies on other stories - fully independent
- **US5 (Dashboard)**: Uses components from US1 (RecentDocumentsList) and US2 (RecentImagingList) - implement after or reuse queries
- **US6 (Settings)**: Includes password reset; otherwise independent
- **US7 (Theme)**: Built on Phase 2 ThemeToggle; adds preferences page

### Within Each User Story

- Components (marked [P]) before page implementations
- Shared components before feature-specific pages
- List pages before detail pages
- All components for a feature can be built in parallel

### Parallel Opportunities

**Phase 1** (all [P] tasks can run in parallel):
```bash
T002, T003, T004, T005, T006, T007  # All shared components/utils
```

**Phase 3 - US1** (components in parallel):
```bash
T014, T015, T016              # Card, Filters, List
T020, T021                    # Viewer, Form
```

**Phase 4 - US2** (components in parallel):
```bash
T025, T026, T027              # Card, Filters, List
T031                          # Toolbar (before viewer)
```

**Multiple User Stories** (after Phase 2):
```bash
# Can work on US1 and US2 simultaneously
# Can work on US3, US4, US5 simultaneously
# Can work on US6, US7 simultaneously
```

---

## Parallel Example: User Story 1

```bash
# Launch all card/list components together:
Task: "Create DocumentCard component in apps/web/components/documents/document-card.tsx"
Task: "Create DocumentFilters component in apps/web/components/documents/document-filters.tsx"
Task: "Create DocumentsList component in apps/web/components/documents/documents-list.tsx"

# Launch viewer components together:
Task: "Create DocumentViewer component in apps/web/components/documents/document-viewer.tsx"
Task: "Create DocumentForm component in apps/web/components/documents/document-form.tsx"
```

---

## Implementation Strategy

### MVP First (P1 Stories Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (dashboard layout + theme)
3. Complete Phase 3: User Story 1 (Documents)
4. **STOP and VALIDATE**: Test document upload, list, view, edit, delete
5. Deploy/demo if ready

### Incremental Delivery

1. Setup + Foundational → Foundation ready
2. Add US1 (Documents) → Test → Deploy (MVP!)
3. Add US2 (Imaging) → Test → Deploy
4. Add US3 (Medications) → Test → Deploy
5. Add US4 (Family) → Test → Deploy
6. Add US5 (Dashboard) → Test → Deploy
7. Add US6 + US7 (Settings/Theme) → Test → Deploy
8. Polish → Final release

### Priority-Based Delivery

- **P1 (Critical)**: US1 + US2 = Core value proposition
- **P2 (Important)**: US3 + US4 + US5 = Enhanced experience
- **P3 (Nice-to-have)**: US6 + US7 = Polish and preferences

---

## Summary

| Phase | Tasks | User Story | Priority |
|-------|-------|------------|----------|
| Phase 1 | T001-T008 | Setup | - |
| Phase 2 | T009-T013 | Foundational | - |
| Phase 3 | T014-T024 | US1: Documents | P1 |
| Phase 4 | T025-T035 | US2: Imaging | P1 |
| Phase 5 | T036-T043 | US3: Medications | P2 |
| Phase 6 | T044-T050 | US4: Family | P2 |
| Phase 7 | T051-T054 | US5: Dashboard | P2 |
| Phase 8 | T055-T064 | US6: Settings | P3 |
| Phase 9 | T065-T069 | US7: Theme | P3 |
| Phase 10 | T070-T076 | Polish | - |

**Total Tasks**: 76
**Parallelizable Tasks**: 38 (50%)

---

## Notes

- [P] tasks = different files, no dependencies - can run in parallel
- [Story] label maps task to specific user story for traceability
- Each user story is independently completable and testable
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- All pages use existing backend queries/actions from PRD-2
- File uploads use client-side upload to Supabase Storage
- Routes use `/dashboard/*` pattern per existing codebase structure
- Sidebar has "My Records" group with Documents/Imaging as sub-items per frontend-ref
