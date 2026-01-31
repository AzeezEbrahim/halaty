# Halaty PRD-3: Frontend Core

## Overview

| PRD | Focus | Status |
|-----|-------|--------|
| **PRD-1** | Foundation & Database | COMPLETE |
| **PRD-2** | Backend API | COMPLETE |
| **PRD-3** | Frontend Core | THIS PRD |
| PRD-4 | Features & Polish | Deferred |

**Goal**: Build the complete frontend experience. Create the missing pages (documents, imaging, medications, family, settings), implement file upload flows, add DICOM viewer, and deliver a polished user interface.

---

## 1. Current State (PRD-2 Complete)

### Backend Ready (All Implemented)
- Auth actions: signUp, signIn, signOut, resetPassword, updatePassword
- Profile actions: createProfile, updateProfile, deleteProfile, switchProfile, uploadAvatar
- Document actions: createDocument, updateDocument, deleteDocument
- Imaging actions: createImagingStudy, updateImagingStudy, uploadImagingInstance, deleteImagingStudy
- Medication actions: createMedication, updateMedication, toggleMedicationActive, deleteMedication, uploadMedicationPhoto
- All queries: getCurrentUser, getProfiles, getDocuments, getImagingStudies, getMedications, etc.
- Middleware protecting /dashboard and /settings routes

### Existing UI (Already Connected to Backend)
- **login-form.tsx** - Connected to signIn action with useActionState, error handling, loading states
- **signup-form.tsx** - Connected to signUp action
- **dashboard/page.tsx** - Fetches real user data (getCurrentUser, getProfiles, checkProfileLimit)
- **app-sidebar.tsx** - Working with real user data
- **profile-switcher.tsx** - Connected to switchProfile action, shows all profiles
- **dashboard-header.tsx** - Includes ProfileSwitcher and ProfileForm dialog
- **profile-form.tsx** - Profile create/edit dialog (exists)
- **nav-user.tsx** - User dropdown in sidebar

### Pages That Don't Exist Yet
- `/dashboard/documents` - Documents list page
- `/dashboard/documents/[id]` - Document detail/viewer page
- `/dashboard/imaging` - Imaging studies list page
- `/dashboard/imaging/[id]` - DICOM viewer page
- `/dashboard/medications` - Medications list page
- `/dashboard/family` - Family members management page
- `/settings` - Settings pages (profile, preferences)
- `/forgot-password` - Password reset request page
- `/reset-password` - Password reset confirmation page

---

## 2. Architecture Decisions

### 2.1 Server Components by Default
Use React Server Components for data fetching. Client Components only for interactivity.

### 2.2 Form Handling
- `useActionState` for Server Action forms
- Zod validation on client (immediate feedback) + server (security)
- Loading states with `useFormStatus`

### 2.3 Internationalization
- next-intl for i18n
- CSS logical properties (margin-inline-start, padding-inline-end)
- dir="rtl" on html element for Arabic

### 2.4 File Uploads
- Client-side upload directly to Supabase Storage
- Server Action creates database record after upload success
- Progress indicators for large files

---

## 3. MVP Scope

### Already Done (PRD-2)
- [x] Auth forms connected (login, signup) with useActionState
- [x] Dashboard with real user data
- [x] Profile switching in header
- [x] Profile create/edit dialog

### Must Have (This PRD)
1. Documents page (upload, list, view, edit, delete)
2. Imaging page (upload, list, DICOM viewer)
3. Medications page (CRUD with photo upload)
4. Family page (manage profiles, avatar upload)
5. Settings page (profile settings, preferences)
6. Password reset flow (forgot-password, reset-password pages)
7. Dashboard quick actions and recent items
8. Theme toggle (dark/light/system)
9. Shared dashboard layout (extract from page.tsx)

### Defer to PRD-4
- Case studies and sharing
- Global search
- Notifications system
- RTL/Arabic support
- Subscription/billing page
- Security settings (2FA, OAuth linking)
- AI features

---

## 4. New Files to Create

### 4.1 Dashboard Layout (Extract & Reuse)

Currently dashboard/page.tsx contains the full layout. Extract to a reusable layout:

```
apps/web/app/dashboard/
├── layout.tsx                  # NEW: Shared layout with sidebar, header
├── page.tsx                    # UPDATE: Just dashboard content
└── loading.tsx                 # NEW: Loading skeleton
```

The layout should:
- Wrap SidebarProvider, AppSidebar, SidebarInset
- Fetch user data once (getCurrentUser, getProfiles, checkProfileLimit)
- Pass data to header via context or props
- Be reused by all /dashboard/* pages

### 4.2 Theme Toggle

```
apps/web/components/
└── theme-toggle.tsx            # NEW: Dark/light/system toggle button
```

Add to dashboard header or nav-user dropdown.

### 4.3 Dashboard Content

```
apps/web/app/dashboard/
├── page.tsx                    # Dashboard home (update existing)
└── loading.tsx                 # Loading skeleton
```

**Dashboard Content:**
- Welcome message with active profile name
- Quick action cards: Upload Document, Upload Imaging, Add Medication
- Recent documents list (last 5)
- Recent imaging studies list (last 5)
- Storage usage indicator

### 4.3 Documents

```
apps/web/app/dashboard/documents/
├── page.tsx                    # Documents list
├── loading.tsx                 # Loading skeleton
├── [id]/
│   ├── page.tsx               # Document detail/viewer
│   └── loading.tsx

apps/web/components/documents/
├── document-upload-dialog.tsx  # Upload modal
├── document-card.tsx           # Document list item
├── document-filters.tsx        # Filter controls
├── document-viewer.tsx         # PDF/image viewer
└── document-form.tsx           # Edit metadata form
```

**Documents Page Features:**
- Upload button → opens dialog
- Filter by: format (PDF, JPG, PNG), date range, search
- Grid/list view toggle
- Document cards with thumbnail, title, date, hospital
- Click → opens detail page with viewer

### 4.4 Imaging

```
apps/web/app/dashboard/imaging/
├── page.tsx                    # Imaging studies list
├── loading.tsx
├── [id]/
│   ├── page.tsx               # DICOM viewer page
│   └── loading.tsx

apps/web/components/imaging/
├── imaging-upload-dialog.tsx   # Upload modal (multi-file)
├── imaging-card.tsx            # Study list item
├── imaging-filters.tsx         # Filter controls
├── dicom-viewer.tsx            # DICOM viewer wrapper
└── dicom-toolbar.tsx           # Viewer controls (zoom, pan, window/level)
```

**Imaging Page Features:**
- Upload button → opens dialog (supports multiple DICOM files)
- Filter by: modality, date range, search
- Study cards with thumbnail, modality icon, body part, date
- Click → opens DICOM viewer

**DICOM Viewer:**
- Use DWV (dwv-react) for MVP
- Basic controls: zoom, pan, window/level, reset
- Series navigation (if multiple series)
- Instance navigation (scroll through slices)

### 4.5 Medications

```
apps/web/app/dashboard/medications/
├── page.tsx                    # Medications list
└── loading.tsx

apps/web/components/medications/
├── medication-dialog.tsx       # Create/edit modal
├── medication-card.tsx         # Medication list item
├── medication-filters.tsx      # Filter controls (active/inactive)
└── medication-photo-upload.tsx # Photo upload component
```

**Medications Page Features:**
- Add medication button → opens dialog
- Filter by: active/inactive, search
- Medication cards with photo, name, dosage, frequency
- Toggle active/inactive
- Edit/delete actions

### 4.6 Family (Profiles)

```
apps/web/app/dashboard/family/
├── page.tsx                    # Family members list
└── loading.tsx

apps/web/components/family/
├── profile-dialog.tsx          # Create/edit profile modal
├── profile-card.tsx            # Profile list item
├── avatar-upload.tsx           # Avatar upload component
└── avatar-picker.tsx           # Color picker for default avatar
```

**Family Page Features:**
- Owner profile card (cannot delete)
- Add family member button (checks subscription limit)
- Profile cards with avatar, name, relationship, stats
- Edit profile → opens dialog
- Delete profile (confirmation required)
- Switch to profile button

### 4.7 Settings

```
apps/web/app/settings/
├── page.tsx                    # Settings overview/redirect
├── layout.tsx                  # Settings layout with tabs
├── profile/
│   └── page.tsx               # Profile settings (owner demographics)
├── preferences/
│   └── page.tsx               # App preferences (theme, language)
└── loading.tsx

apps/web/components/settings/
├── settings-nav.tsx            # Settings sidebar/tabs
├── profile-form.tsx            # Profile edit form
└── preferences-form.tsx        # Preferences form
```

**Settings Pages:**
- Profile: Edit owner profile (name, DOB, medical info)
- Preferences: Theme toggle, language (English only for MVP)

---

## 5. Files to Update

### 5.1 Root Layout
```
apps/web/app/layout.tsx
```
- Add ThemeProvider (next-themes) if not present
- Add Toaster for notifications (sonner) if not present

### 5.2 Dashboard Page → Extract Layout
```
apps/web/app/dashboard/page.tsx → apps/web/app/dashboard/layout.tsx
```
- Extract SidebarProvider, AppSidebar, DashboardHeader to layout.tsx
- page.tsx should only contain dashboard content (quick actions, recent items)
- This allows all /dashboard/* pages to share the layout

### 5.3 App Sidebar
```
apps/web/components/app-sidebar.tsx
```
- Add "Family" nav item to navMain
- Verify all routes match actual pages being created

### 5.4 Password Reset Pages
```
apps/web/app/forgot-password/page.tsx    # NEW
apps/web/app/reset-password/page.tsx     # NEW
```
- forgot-password: Form to request password reset email
- reset-password: Form to set new password (after clicking email link)

---

## 6. Dependencies to Add

```json
// apps/web/package.json
{
  "dependencies": {
    "next-themes": "^0.4.4",
    "sonner": "^1.7.0",
    "dwv": "^0.37.0",
    "react-pdf": "^9.2.0",
    "@react-pdf-viewer/core": "^3.12.0"
  }
}
```

---

## 7. Component Specifications

### 7.1 Profile Switcher (ALREADY EXISTS)

```typescript
// apps/web/components/profile-switcher.tsx - DONE
// ✓ Shows current profile avatar + name
// ✓ Dropdown with all profiles
// ✓ Click profile → calls switchProfile action
// ✓ Shows check mark on active profile
// ✓ "Add Family Member" button (calls onAddProfile callback)
```

### 7.2 Document Upload Dialog

```typescript
// apps/web/components/documents/document-upload-dialog.tsx
// - Drag & drop zone
// - File type validation (PDF, JPG, PNG)
// - Size validation (max 50MB)
// - Required: Title, Date
// - Optional: Hospital, Doctor, Notes, Tags
// - Upload progress indicator
// - On success: refresh documents list
```

### 7.3 DICOM Viewer

```typescript
// apps/web/components/imaging/dicom-viewer.tsx
// - Wrapper around DWV
// - Loads DICOM from signed URL
// - Controls: zoom in/out, pan, window/level presets
// - Series selector (if multiple)
// - Instance slider (scroll through slices)
// - Metadata display (patient, study date, modality)
```

### 7.4 Medication Card

```typescript
// apps/web/components/medications/medication-card.tsx
// - Photo (or placeholder icon)
// - Name, dosage, frequency
// - Start date, end date (if set)
// - Active/inactive badge
// - Toggle switch for active status
// - Edit/delete dropdown menu
```

---

## 8. Page Data Requirements

### Dashboard
```typescript
// Fetch in page.tsx (Server Component)
const user = await getCurrentUser();
const recentDocs = await getDocuments({ limit: 5 });
const recentImaging = await getImagingStudies({ limit: 5 });
const stats = await getProfileWithStats(user.activeProfileId);
```

### Documents List
```typescript
// Fetch in page.tsx with searchParams
const documents = await getDocuments({
  profileId: user.activeProfileId,
  format: searchParams.format,
  search: searchParams.q,
  limit: 20,
  offset: searchParams.page * 20
});
const stats = await getDocumentStats(user.activeProfileId);
```

### Imaging List
```typescript
// Fetch in page.tsx with searchParams
const studies = await getImagingStudies({
  profileId: user.activeProfileId,
  modality: searchParams.modality,
  search: searchParams.q,
  limit: 20
});
const stats = await getImagingStats(user.activeProfileId);
```

### Medications
```typescript
// Fetch in page.tsx with searchParams
const medications = await getMedications({
  profileId: user.activeProfileId,
  isActive: searchParams.active === 'true' ? true : searchParams.active === 'false' ? false : undefined,
  search: searchParams.q
});
const stats = await getMedicationStats(user.activeProfileId);
```

### Family
```typescript
// Fetch in page.tsx
const profiles = await getProfiles();
const subscription = user.subscription; // for limit check
```

---

## 9. Implementation Order

### Phase 1: Dashboard Layout & Theme
1. Extract dashboard layout from page.tsx to layout.tsx
2. Add next-themes and sonner to dependencies (if not present)
3. Update root layout with ThemeProvider and Toaster
4. Create theme-toggle component
5. Add theme toggle to nav-user dropdown or header
6. Create password reset pages (forgot-password, reset-password)

### Phase 2: Dashboard Content
1. Update dashboard page with quick action cards
2. Add recent documents section (fetches from getDocuments)
3. Add recent imaging section (fetches from getImagingStudies)
4. Add profile stats display
5. Create loading skeleton

### Phase 3: Documents
1. Create documents list page
2. Create document-card component
3. Create document-upload-dialog
4. Create document detail page
5. Create document-viewer (PDF/image)
6. Add document filters

### Phase 4: Imaging
1. Create imaging list page
2. Create imaging-card component
3. Create imaging-upload-dialog
4. Install and configure DWV
5. Create dicom-viewer component
6. Create imaging detail page

### Phase 5: Medications
1. Create medications page
2. Create medication-card component
3. Create medication-dialog (create/edit)
4. Create medication-photo-upload
5. Add medication filters

### Phase 6: Family & Settings
1. Create family page
2. Create profile-card component
3. Create profile-dialog (create/edit)
4. Create avatar-upload component
5. Create settings layout
6. Create profile settings page
7. Create preferences page

---

## 10. Verification Checklist

### Auth Flow (Mostly Done - PRD-2)
- [x] Signup form validates input and shows errors
- [x] Signup creates user and redirects to dashboard
- [x] Login form validates input and shows errors
- [x] Login authenticates and redirects to dashboard
- [x] Logout clears session and redirects to login
- [x] Protected routes redirect to login when unauthenticated
- [ ] Forgot password sends reset email
- [ ] Reset password updates password

### Dashboard
- [ ] Shows current user's active profile name
- [ ] Quick actions navigate to correct pages
- [ ] Recent documents show real data
- [ ] Recent imaging shows real data

### Documents
- [ ] Upload dialog accepts PDF/JPG/PNG
- [ ] Upload creates record in database
- [ ] Documents list shows uploaded documents
- [ ] Filters work (format, search)
- [ ] Document viewer displays PDF/images
- [ ] Edit updates document metadata
- [ ] Delete removes document and file

### Imaging
- [ ] Upload dialog accepts DICOM files
- [ ] Upload creates study/series/instance records
- [ ] Imaging list shows uploaded studies
- [ ] Filters work (modality, search)
- [ ] DICOM viewer displays imaging
- [ ] Viewer controls work (zoom, pan, window/level)
- [ ] Delete removes study and files

### Medications
- [ ] Create medication with required fields
- [ ] Edit medication updates record
- [ ] Toggle active/inactive works
- [ ] Photo upload works
- [ ] Delete removes medication and photo
- [ ] Filters work (active/inactive, search)

### Family
- [ ] Shows all profiles for user
- [ ] Create profile respects subscription limit
- [ ] Edit profile updates record
- [ ] Delete profile removes record (not owner)
- [ ] Switch profile updates active profile
- [ ] Avatar upload works

### Settings
- [ ] Profile form loads current data
- [ ] Profile form saves changes
- [ ] Theme toggle changes theme
- [ ] Theme persists on reload

---

## 11. UI/UX Guidelines

### Design System
- Use shadcn/ui components exclusively
- Nova theme with stone base, indigo accent
- Dark theme by default
- Consistent spacing (4px grid)

### Loading States
- Skeleton loaders for data fetching
- Button loading spinners for actions
- Progress bars for file uploads

### Error Handling
- Toast notifications for action results
- Inline errors for form validation
- Empty states with helpful messages

### Responsive Design
- Mobile-first approach
- Sidebar collapses on mobile
- Cards stack on small screens
- Touch-friendly targets (44px minimum)

---

## 12. Notes

- No tests requested - manual verification via app
- Use speckit workflow (specify, plan, tasks, implement)
- Commit after each phase
- Solo developer - keep it simple
- Case studies and sharing deferred to PRD-4
- RTL/Arabic support deferred to PRD-4
- AI features deferred to PRD-4
