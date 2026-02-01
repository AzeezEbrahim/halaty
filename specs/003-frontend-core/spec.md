# Feature Specification: Frontend Core

**Feature Branch**: `003-frontend-core`
**Created**: 2026-01-30
**Status**: Draft
**Input**: User description: "Build complete frontend UI for Halaty health records app - PRD-3"

## Overview

Build the complete frontend experience for Halaty, a personal and family health records hub. Users need interfaces to upload and manage medical documents (PDF/JPG/PNG), view imaging studies (DICOM), track medications, manage family member profiles, and configure account settings. The backend APIs are fully implemented (PRD-2 complete); this PRD focuses exclusively on creating the user-facing pages and components.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Upload and View Medical Documents (Priority: P1)

A user wants to upload their medical documents (lab results, prescriptions, reports) and view them later. They can upload PDF, JPG, or PNG files, add metadata like title, date, hospital name, and doctor name, then browse and filter their documents to find specific records.

**Why this priority**: Document management is the core value proposition of Halaty. Without the ability to upload and view documents, the app provides no value. This is the foundation for all other features.

**Independent Test**: User can complete full document lifecycle (upload, view list, view detail, edit metadata, delete) with real data stored in database and files in storage.

**Acceptance Scenarios**:

1. **Given** a logged-in user on the Documents page, **When** they click "Upload Document" and select a PDF file with title "Blood Test" and date "2026-01-15", **Then** the file uploads successfully, a database record is created, and the document appears in the documents list.

2. **Given** a user with multiple documents, **When** they filter by format "PDF", **Then** only PDF documents are shown in the list.

3. **Given** a user viewing the documents list, **When** they click on a document card, **Then** they see the document detail page with a viewer displaying the PDF/image content.

4. **Given** a user on a document detail page, **When** they click "Edit" and change the title, **Then** the title updates in the database and the UI reflects the change.

5. **Given** a user on a document detail page, **When** they click "Delete" and confirm, **Then** the document record and file are removed, and they return to the documents list.

---

### User Story 2 - View Medical Imaging with DICOM Viewer (Priority: P1)

A user wants to upload their medical imaging studies (X-rays, CT scans, MRIs) in DICOM format and view them using a medical image viewer with standard controls (zoom, pan, window/level adjustment).

**Why this priority**: Medical imaging is a key differentiator for Halaty - most personal health record apps don't support DICOM viewing. This provides unique value to users with imaging studies.

**Independent Test**: User can upload DICOM files, see them listed with metadata (modality, body part, study date), and view them in a functional DICOM viewer with basic manipulation controls.

**Acceptance Scenarios**:

1. **Given** a logged-in user on the Imaging page, **When** they click "Upload Imaging" and select DICOM files, **Then** the files upload, study/series/instance records are created, and the study appears in the imaging list with extracted metadata.

2. **Given** a user viewing the imaging list, **When** they filter by modality "CT", **Then** only CT studies are shown.

3. **Given** a user viewing an imaging study detail, **When** the DICOM viewer loads, **Then** they can see the medical image with controls for zoom, pan, and window/level adjustment.

4. **Given** a user in the DICOM viewer with a multi-slice study, **When** they scroll or use the slider, **Then** they can navigate through different slices/instances.

---

### User Story 3 - Manage Medications (Priority: P2)

A user wants to track their current and past medications, including name, dosage, frequency, and optionally a photo of the medication packaging. They can mark medications as active or inactive.

**Why this priority**: Medication tracking is essential for users managing chronic conditions or multiple prescriptions. It's simpler than documents/imaging but provides immediate practical value.

**Independent Test**: User can add a medication with all fields, see it in the list, toggle its active status, upload a photo, and delete it.

**Acceptance Scenarios**:

1. **Given** a logged-in user on the Medications page, **When** they click "Add Medication" and enter name "Aspirin", dosage "100mg", frequency "Once daily", **Then** the medication is created and appears in the list.

2. **Given** a user with active and inactive medications, **When** they filter by "Active", **Then** only active medications are shown.

3. **Given** a user viewing a medication, **When** they toggle the active switch, **Then** the medication status changes and the UI updates accordingly.

4. **Given** a user creating a medication, **When** they upload a photo, **Then** the photo is stored and displayed on the medication card.

---

### User Story 4 - Manage Family Profiles (Priority: P2)

A user (account owner) wants to create profiles for family members (spouse, children, parents) so they can organize health records by person. They can switch between profiles to view that person's records.

**Why this priority**: Multi-profile support is a key feature for family health management. It enables the app to be a central hub for the entire family's health records, increasing engagement and retention.

**Independent Test**: User can create a family member profile, see all profiles listed, switch between profiles, and verify that records are scoped to the active profile.

**Acceptance Scenarios**:

1. **Given** an owner on the Family page, **When** they click "Add Family Member" and enter first name, last name, relationship "Child", date of birth, **Then** a new profile is created and appears in the family list.

2. **Given** an owner viewing the family list, **When** they click on a family member's "Switch" button, **Then** that profile becomes active and the navbar reflects the change.

3. **Given** an owner viewing a non-owner profile, **When** they click "Delete" and confirm, **Then** the profile is removed (owner profile cannot be deleted).

4. **Given** a user creating a profile, **When** they upload an avatar photo, **Then** the avatar is stored and displayed in the profile card and navbar.

5. **Given** a user creating a profile without uploading a photo, **When** they select a color, **Then** a colored avatar with initials is displayed.

---

### User Story 5 - Dashboard Quick Actions and Recent Items (Priority: P2)

A user landing on the dashboard wants to quickly see their recent activity and access common actions. They see quick action buttons to upload documents/imaging or add medications, plus lists of their most recent records.

**Why this priority**: The dashboard is the first thing users see after login. A useful dashboard drives engagement by surfacing recent activity and providing quick access to core actions.

**Independent Test**: Dashboard loads with real user data, quick action buttons navigate to correct pages, and recent items reflect actual database records.

**Acceptance Scenarios**:

1. **Given** a logged-in user landing on the dashboard, **When** the page loads, **Then** they see a welcome message with their active profile name and quick action cards.

2. **Given** a user with documents, **When** the dashboard loads, **Then** the "Recent Documents" section shows the 5 most recent documents.

3. **Given** a user on the dashboard, **When** they click "Upload Document" quick action, **Then** they navigate to the Documents page (or a dialog opens).

---

### User Story 6 - Account Settings and Preferences (Priority: P3)

A user wants to update their account settings including profile information (medical demographics for healthcare providers), display preferences (theme), and password reset functionality.

**Why this priority**: Settings are essential but secondary to core functionality. Users need to be able to customize their experience and update their information, but this doesn't block core usage.

**Independent Test**: User can navigate to settings, update profile information, toggle theme, and request password reset.

**Acceptance Scenarios**:

1. **Given** a user on the Settings > Profile page, **When** they update their medical information (allergies, chronic conditions), **Then** the information is saved and persists on reload.

2. **Given** a user on the Settings > Preferences page, **When** they toggle theme from dark to light, **Then** the theme changes immediately and persists on reload.

3. **Given** a user on the login page, **When** they click "Forgot password" and enter their email, **Then** they receive a password reset email.

4. **Given** a user who clicked a password reset link, **When** they enter a new password on the reset page, **Then** their password is updated and they can log in with the new password.

---

### User Story 7 - Theme Toggle (Priority: P3)

A user wants to switch between dark and light themes, or set the theme to follow their system preference.

**Why this priority**: Theme support enhances user experience and accessibility. Dark mode is the default, but users should have control over their visual preference.

**Independent Test**: Theme toggle changes the UI appearance immediately and the preference persists across sessions.

**Acceptance Scenarios**:

1. **Given** a user on any authenticated page, **When** they click the theme toggle and select "Light", **Then** the entire UI switches to light theme.

2. **Given** a user who selected "System" theme, **When** their OS is in dark mode, **Then** the app displays in dark mode.

3. **Given** a user who set theme to "Dark", **When** they close and reopen the browser, **Then** the theme remains dark.

---

### Edge Cases

- What happens when a user tries to upload a file larger than the limit (50MB for documents, 100MB for imaging)?
  - Show clear error message with the size limit before upload starts.

- How does the system handle unsupported file formats?
  - Validate file type before upload and show error with supported formats list.

- What happens when a user tries to create more profiles than their subscription allows?
  - Show message explaining the limit and prompt to upgrade (or just disable the add button with tooltip).

- What happens when deleting the last/only family member profile?
  - Owner profile cannot be deleted; prevent deletion with clear messaging.

- How does the DICOM viewer handle corrupted or invalid DICOM files?
  - Display error message indicating the file could not be parsed, with option to delete.

- What happens when network fails during file upload?
  - Show upload progress, detect failure, display retry option with error message.

## Requirements *(mandatory)*

### Functional Requirements

#### Dashboard & Layout
- **FR-001**: System MUST display a shared dashboard layout (sidebar, header) across all authenticated pages.
- **FR-002**: System MUST show the active profile name and avatar in the dashboard header.
- **FR-003**: Dashboard MUST display quick action buttons for common tasks (upload document, upload imaging, add medication).
- **FR-004**: Dashboard MUST show the 5 most recent documents and 5 most recent imaging studies for the active profile.

#### Documents
- **FR-005**: System MUST allow users to upload PDF, JPG, and PNG files up to 50MB.
- **FR-006**: Document upload MUST require a title and document date.
- **FR-007**: Document upload MUST allow optional fields: hospital name, doctor name, notes, tags.
- **FR-008**: System MUST display uploaded documents in a list/grid with thumbnail, title, date, and hospital.
- **FR-009**: System MUST allow filtering documents by format (PDF, JPG, PNG) and text search.
- **FR-010**: System MUST display document detail page with embedded viewer (PDF viewer or image display).
- **FR-011**: System MUST allow editing document metadata (title, date, hospital, doctor, notes, tags).
- **FR-012**: System MUST allow deleting documents with confirmation, removing both database record and file.

#### Imaging
- **FR-013**: System MUST allow users to upload DICOM files (single or multiple).
- **FR-014**: Imaging upload MUST create study, series, and instance records with extracted metadata.
- **FR-015**: System MUST display imaging studies in a list with modality, body part, study date, and series/instance counts.
- **FR-016**: System MUST allow filtering imaging studies by modality and text search.
- **FR-017**: System MUST provide a DICOM viewer with zoom, pan, and window/level controls.
- **FR-018**: DICOM viewer MUST support navigation through multiple slices/instances.
- **FR-019**: System MUST allow deleting imaging studies with confirmation, removing all related records and files.

#### Medications
- **FR-020**: System MUST allow creating medications with name, dosage, frequency, start date.
- **FR-021**: System MUST allow optional medication fields: end date, instructions, prescribed by, photo.
- **FR-022**: System MUST display medications in a list with photo, name, dosage, frequency, and active status.
- **FR-023**: System MUST allow filtering medications by active/inactive status and text search.
- **FR-024**: System MUST allow toggling medication active/inactive status.
- **FR-025**: System MUST allow editing and deleting medications.
- **FR-026**: System MUST allow uploading medication photos up to 10MB.

#### Family/Profiles
- **FR-027**: System MUST display all profiles for the account on the Family page.
- **FR-028**: System MUST allow creating new profiles with first name, last name, relationship, date of birth, gender.
- **FR-029**: Profile creation MUST allow optional fields: height, weight, blood type, allergies, chronic conditions, avatar.
- **FR-030**: System MUST enforce subscription profile limits when creating new profiles.
- **FR-031**: System MUST allow switching the active profile from the Family page or navbar.
- **FR-032**: System MUST allow editing profile information.
- **FR-033**: System MUST allow deleting non-owner profiles with confirmation.
- **FR-034**: System MUST allow uploading avatar photos or selecting a color for initial-based avatars.

#### Settings
- **FR-035**: System MUST provide a Settings section with Profile and Preferences pages.
- **FR-036**: Profile settings MUST allow editing owner medical information (allergies, chronic conditions, important notes for healthcare providers).
- **FR-037**: Preferences MUST allow selecting theme (dark, light, system).
- **FR-038**: Theme selection MUST persist across browser sessions.

#### Password Reset
- **FR-039**: System MUST provide a "Forgot Password" page to request password reset.
- **FR-040**: System MUST provide a "Reset Password" page to set new password after clicking email link.

#### Loading & Error States
- **FR-041**: System MUST show loading skeletons while data is being fetched.
- **FR-042**: System MUST show toast notifications for action results (success/error).
- **FR-043**: System MUST display empty states with helpful messages when no data exists.
- **FR-044**: File uploads MUST show progress indicators.

### Key Entities

- **Document**: A medical document (PDF/JPG/PNG) uploaded by the user, associated with a profile. Contains metadata like title, date, hospital, doctor, notes, tags.
- **Imaging Study**: A medical imaging study (DICOM) containing one or more series, each with one or more instances (individual images). Contains metadata like modality, body part, study date.
- **Medication**: A medication record with name, dosage, frequency, dates, active status, and optional photo.
- **Profile**: A person whose health records are tracked (owner or family member). Contains demographics and medical information.
- **User Settings**: User preferences including theme selection (dark/light/system).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users can upload a document and view it in under 60 seconds from clicking "Upload" to seeing it in the viewer.
- **SC-002**: Users can find a specific document among 50+ documents using filters/search in under 15 seconds.
- **SC-003**: DICOM viewer loads and displays first image within 5 seconds for studies under 50MB.
- **SC-004**: Users can complete full medication CRUD workflow (create, view, edit, toggle, delete) in a single session without errors.
- **SC-005**: Users can create a family member profile and switch to viewing their records in under 2 minutes.
- **SC-006**: Theme changes take effect immediately (under 100ms perceived delay) and persist across sessions.
- **SC-007**: All pages display appropriate loading states within 200ms of navigation.
- **SC-008**: 95% of user actions (uploads, edits, deletes) complete successfully with appropriate feedback.
- **SC-009**: Mobile users can complete all core workflows (upload document, view records, manage medications) on devices 375px wide and above.
- **SC-010**: All file upload progress is visible to users with percentage or progress bar indication.

## Assumptions

- Backend APIs from PRD-2 are fully functional and tested.
- Supabase Storage buckets are configured with correct size limits and MIME type restrictions.
- User authentication is working (login, signup, session management).
- The existing dashboard layout, sidebar, and profile switcher components are functional and reusable.
- shadcn/ui components are available and properly configured.
- DWV library is suitable for DICOM viewing needs (basic functionality).

## Out of Scope (Deferred to PRD-4)

- Case studies and sharing functionality
- Global search across all records
- Notifications system
- RTL/Arabic language support
- Subscription and billing management
- Security settings (2FA, OAuth linking)
- AI features (summaries, OCR, suggestions)
