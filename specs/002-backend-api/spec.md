# Feature Specification: Backend API for Halaty Health Records

**Feature Branch**: `002-backend-api`
**Created**: 2026-01-30
**Status**: Draft
**Input**: PRD-2: Backend API - Connect existing UI to working backend functionality including auth, profile management, document upload, DICOM imaging viewer, and medications CRUD

## Overview

This feature connects the existing Halaty UI (login, signup, dashboard pages) to real backend functionality. After PRD-1 established the database foundation (20 tables, RLS policies, storage buckets), this PRD implements the server actions, queries, and components that enable users to actually use the application.

**Primary Goal**: Users can sign up, log in, manage health profiles for themselves and family members, upload and view health documents, view DICOM medical imaging, and track medications.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Account Creation and Login (Priority: P1)

A new user visits Halaty and creates an account using their email address. After verifying their email, they can log in and access their personal dashboard. The system automatically creates their user record, primary profile, and free subscription.

**Why this priority**: Without authentication, users cannot access any protected features. This is the foundation for all other functionality.

**Independent Test**: Can be fully tested by creating a new account, confirming email, logging in, and verifying the dashboard shows the user's name. Delivers immediate value as users gain secure access to their health records space.

**Acceptance Scenarios**:

1. **Given** a visitor on the signup page, **When** they enter a valid email and password (min 8 characters), **Then** they receive a confirmation email and see a "check your email" message
2. **Given** a user who received a confirmation email, **When** they click the confirmation link, **Then** they are redirected to the dashboard with an active session
3. **Given** a registered user on the login page, **When** they enter valid credentials, **Then** they are redirected to their dashboard showing their profile name
4. **Given** a logged-in user, **When** they click logout, **Then** they are signed out and redirected to the login page
5. **Given** an unauthenticated user, **When** they try to access /dashboard directly, **Then** they are redirected to the login page

---

### User Story 2 - Profile Management (Priority: P1)

A logged-in user can view their profile information and create additional profiles for family members (up to the limit allowed by their subscription). They can switch between profiles to manage health records for different family members.

**Why this priority**: Multi-profile support is core to the app's value proposition - managing health records for an entire family from one account.

**Independent Test**: Can be tested by logging in, viewing profile details, creating a family member profile, and switching between profiles. Each profile switch should show different data contexts.

**Acceptance Scenarios**:

1. **Given** a logged-in user, **When** they view their dashboard, **Then** they see their active profile's name, avatar (or placeholder), and basic info
2. **Given** a user with available profile slots, **When** they create a new family profile with name, relationship, and optional date of birth, **Then** the new profile appears in their profile list
3. **Given** a user with multiple profiles, **When** they switch to a different profile, **Then** the dashboard context changes to show that profile's information
4. **Given** a user at their subscription's profile limit, **When** they try to create another profile, **Then** they see a message indicating they need to upgrade their subscription
5. **Given** a user with a family profile, **When** they edit that profile's details, **Then** the changes are saved and reflected immediately

---

### User Story 3 - Document Upload and Viewing (Priority: P1)

A user can upload health documents (PDFs, images) for the active profile and view them later. Documents can include lab results, prescriptions, insurance cards, or any health-related files.

**Why this priority**: Document storage is a primary use case - users need a secure place to keep health records accessible from anywhere.

**Independent Test**: Can be tested by uploading a PDF document, seeing it in the documents list, and clicking to view the document. Delivers immediate value as a secure document vault.

**Acceptance Scenarios**:

1. **Given** a user viewing their documents page, **When** they select a file (PDF or image) and upload it, **Then** the file is stored securely and a document record is created
2. **Given** a user who has uploaded documents, **When** they view the documents list, **Then** they see all documents for the active profile with name, type, and upload date
3. **Given** a user viewing a document in the list, **When** they click on it, **Then** they can view the document (PDF viewer or image display)
4. **Given** a user viewing a document, **When** they edit the document's metadata (name, category, notes), **Then** the changes are saved
5. **Given** a user with a document, **When** they delete the document, **Then** both the file and database record are removed

---

### User Story 4 - Medical Imaging Upload and DICOM Viewer (Priority: P2)

A user can upload medical imaging files (DICOM format from CT scans, MRIs, X-rays) and view them using an interactive viewer with standard medical imaging controls.

**Why this priority**: DICOM viewing is a differentiating feature but requires more complex implementation. Core document functionality should work first.

**Independent Test**: Can be tested by uploading a DICOM file, creating an imaging study record, and opening the viewer to see the image with zoom/pan controls.

**Acceptance Scenarios**:

1. **Given** a user on the imaging page, **When** they upload a DICOM file with study metadata (study date, description, body part), **Then** an imaging study record is created and the file is stored
2. **Given** a user with uploaded imaging studies, **When** they view the imaging list, **Then** they see all studies for the active profile with date, description, and modality
3. **Given** a user viewing an imaging study, **When** they open the DICOM viewer, **Then** they see the medical image rendered in the browser
4. **Given** a user in the DICOM viewer, **When** they use viewer controls, **Then** they can zoom, pan, and adjust window/level (brightness/contrast)
5. **Given** a user with an imaging study, **When** they delete the study, **Then** all related files and database records are removed

---

### User Story 5 - Medications Tracking (Priority: P2)

A user can add medications they are taking, including dosage information and schedule. They can mark medications as active or inactive and track their medication history.

**Why this priority**: Medication tracking completes the health records trio (documents, imaging, medications) but is simpler to implement than imaging.

**Independent Test**: Can be tested by adding a medication with name and dosage, seeing it in the list, and toggling its active status.

**Acceptance Scenarios**:

1. **Given** a user on the medications page, **When** they add a medication with name, dosage, frequency, and optional notes, **Then** the medication is saved and appears in their list
2. **Given** a user with medications, **When** they view the medications list, **Then** they see active and inactive medications clearly distinguished
3. **Given** a user viewing a medication, **When** they toggle its active status, **Then** the medication moves between active/inactive sections
4. **Given** a user with a medication, **When** they edit the medication details, **Then** the changes are saved
5. **Given** a user with a medication, **When** they delete it, **Then** it is removed from their records

---

### User Story 6 - Password Reset (Priority: P3)

A user who has forgotten their password can request a reset email and set a new password.

**Why this priority**: Important for user experience but not blocking core functionality. Users can still contact support as a workaround.

**Independent Test**: Can be tested by requesting a password reset, receiving the email, clicking the link, and setting a new password that works for login.

**Acceptance Scenarios**:

1. **Given** a user on the login page, **When** they click "forgot password" and enter their email, **Then** they receive a password reset email
2. **Given** a user with a reset email, **When** they click the reset link and enter a new password, **Then** their password is updated and they can log in with it

---

### Edge Cases

- What happens when a user uploads a file that exceeds the size limit? System shows a clear error message before upload begins (client-side validation).
- What happens when a user's session expires while they're filling a form? System redirects to login and preserves the return URL to resume after login.
- What happens when a DICOM file is corrupted or invalid? System shows an error in the viewer with a message to re-upload or contact support.
- What happens when a user tries to access another user's documents via URL manipulation? RLS policies block access; user sees a "not found" error.
- What happens when storage upload fails mid-way? System does not create a database record; user can retry the upload.
- What happens when a user's email confirmation link expires? User can request a new confirmation email from the login page.

---

## Requirements *(mandatory)*

### Functional Requirements

**Authentication**
- **FR-001**: System MUST allow new users to create accounts using email and password
- **FR-002**: System MUST send email confirmation before activating accounts
- **FR-003**: System MUST authenticate users via email/password and maintain sessions
- **FR-004**: System MUST protect dashboard and settings routes from unauthenticated access
- **FR-005**: System MUST allow users to log out and invalidate their session
- **FR-006**: System MUST allow users to request password reset via email
- **FR-007**: System MUST validate password strength (minimum 8 characters)

**Profile Management**
- **FR-008**: System MUST automatically create a primary profile when a user signs up
- **FR-009**: System MUST allow users to create additional profiles for family members
- **FR-010**: System MUST enforce profile limits based on user's subscription tier
- **FR-011**: System MUST allow users to switch active profile context
- **FR-012**: System MUST allow users to edit profile details (name, date of birth, relationship)
- **FR-013**: System MUST allow users to upload and change profile avatars
- **FR-014**: System MUST allow users to delete non-primary profiles

**Document Management**
- **FR-015**: System MUST allow users to upload documents (PDF, images) for the active profile
- **FR-016**: System MUST store documents securely with access restricted to the owning user
- **FR-017**: System MUST display a list of documents for the active profile
- **FR-018**: System MUST allow users to view uploaded documents (PDF viewer, image display)
- **FR-019**: System MUST allow users to edit document metadata (name, category, notes)
- **FR-020**: System MUST allow users to delete documents (file and database record)

**Medical Imaging**
- **FR-021**: System MUST allow users to upload DICOM medical imaging files
- **FR-022**: System MUST create imaging study records with metadata (date, description, modality, body part)
- **FR-023**: System MUST display a list of imaging studies for the active profile
- **FR-024**: System MUST provide a DICOM viewer to display medical images in the browser
- **FR-025**: System MUST support viewer controls: zoom, pan, window/level adjustment
- **FR-026**: System MUST allow users to delete imaging studies and associated files

**Medications**
- **FR-027**: System MUST allow users to add medications with name, dosage, frequency
- **FR-028**: System MUST display medications list with active/inactive status
- **FR-029**: System MUST allow users to toggle medication active status
- **FR-030**: System MUST allow users to edit medication details
- **FR-031**: System MUST allow users to delete medications
- **FR-032**: System MUST allow users to upload medication photos (for pill identification)

**Data Integrity**
- **FR-033**: System MUST validate all user input before saving
- **FR-034**: System MUST show clear error messages when validation fails
- **FR-035**: System MUST show loading/pending states during async operations
- **FR-036**: System MUST ensure storage files and database records remain synchronized

---

### Key Entities

- **User**: Account holder with email credentials, can own multiple profiles. Has subscription tier determining profile limits.
- **Profile**: Health record context for a person (self or family member). Contains name, relationship to user, date of birth, avatar. All health records belong to a profile.
- **Document**: Health document (PDF, image) belonging to a profile. Has metadata: name, category, notes, file path, upload date.
- **Imaging Study**: Medical imaging record with one or more DICOM files. Contains study date, description, modality (CT, MRI, X-ray), body part.
- **Medication**: Medication record with name, dosage, frequency, active status, optional photo. Belongs to a profile.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Users can complete account creation (signup to dashboard) in under 3 minutes
- **SC-002**: Users can upload a document and see it in their list within 10 seconds of upload completion
- **SC-003**: DICOM images load and display in the viewer within 5 seconds for files under 50MB
- **SC-004**: Profile switching reflects the new context immediately (under 1 second perceived delay)
- **SC-005**: All protected routes redirect unauthenticated users to login within 500ms
- **SC-006**: 100% of form submissions show clear feedback (success message or error details)
- **SC-007**: Users can manage medications (add, edit, toggle, delete) without page refreshes
- **SC-008**: System handles 100 concurrent users without degradation in response times
- **SC-009**: All user data remains isolated - no cross-user data leakage under any circumstance
- **SC-010**: File uploads show progress indication and can handle files up to 50MB

---

## Assumptions

- Email delivery is handled by Supabase Auth and works reliably
- Users have modern browsers that support the DICOM viewer library
- Initial MVP targets individual/family use (not healthcare provider workflows)
- Free tier allows 2 profiles (self + 1 family member); paid tiers allow more
- File size limit of 50MB per upload is acceptable for MVP
- DICOM files are standard conformant; non-standard files may not render correctly
- Users understand basic medical imaging concepts (this is a personal records app, not diagnostic tool)

---

## Out of Scope (Deferred)

- OAuth providers (Google, Apple sign-in)
- Case studies and sharing with healthcare providers
- Background job processing (OCR, AI summaries)
- Payment integration (Polar.sh)
- Mobile app (web-first approach)
- HIPAA compliance certification (infrastructure supports it, but formal certification deferred)
- Multi-language support
