# Page Contracts: Frontend Core

**Feature**: 003-frontend-core
**Date**: 2026-01-30

## Overview

This document defines the contract for each page: its route, data requirements, components, and behavior.

---

## Dashboard Pages

### `/dashboard` (Update existing)

**Purpose**: Landing page after login with quick actions and recent activity

**Data Requirements**:
```typescript
const user = await getCurrentUser();
const recentDocs = await getDocuments({ profileId: user.activeProfile.id, limit: 5 });
const recentImaging = await getImagingStudies({ profileId: user.activeProfile.id, limit: 5 });
```

**Layout**: Uses dashboard layout (sidebar, header)

**Components**:
- `QuickActionCard` - Buttons for Upload Document, Upload Imaging, Add Medication
- `RecentDocumentsList` - Last 5 documents with cards
- `RecentImagingList` - Last 5 imaging studies
- `EmptyState` - When no documents/imaging exist

**Behavior**:
- Quick action cards navigate to respective pages
- Recent items are clickable → navigate to detail page
- Shows active profile name in welcome message

---

### `/dashboard/documents`

**Purpose**: List and manage medical documents

**Data Requirements**:
```typescript
interface PageProps {
  searchParams: {
    format?: 'pdf' | 'jpg' | 'png';
    q?: string;
    page?: string;
  };
}

const documents = await getDocuments({
  profileId: activeProfile.id,
  format: searchParams.format,
  search: searchParams.q,
  limit: 20,
  offset: (page - 1) * 20,
});
const stats = await getDocumentStats(activeProfile.id);
```

**Components**:
- `DocumentFilters` - Format dropdown, search input
- `ViewToggle` - Grid/List view switcher
- `DocumentsList` - Grid or table based on view
- `DocumentCard` - Used in grid view
- `DocumentUploadDialog` - Upload modal
- `EmptyState` - No documents message

**Behavior**:
- Filter changes update URL searchParams
- View toggle stores preference in searchParams (`?view=grid` or `?view=list`)
- Grid view shows cards, List view shows data table
- Click card/row → navigate to `/dashboard/documents/[id]`
- Upload button opens dialog
- Successful upload refreshes list

---

### `/dashboard/documents/[id]`

**Purpose**: View document detail with embedded viewer

**Data Requirements**:
```typescript
const document = await getDocument(params.id);
const signedUrl = await getDocumentSignedUrl(document.file_path);
```

**Components**:
- `DocumentViewer` - PDF iframe or image display
- `DocumentMetadata` - Title, date, hospital, doctor, notes, tags
- `DocumentActions` - Edit, Delete buttons
- `DocumentForm` - Edit metadata dialog

**Behavior**:
- PDF renders in iframe, images render in img tag
- Edit opens form dialog
- Delete shows confirmation → removes and redirects to list
- Back button returns to list

---

### `/dashboard/imaging`

**Purpose**: List and manage imaging studies

**Data Requirements**:
```typescript
const studies = await getImagingStudies({
  profileId: activeProfile.id,
  modality: searchParams.modality,
  search: searchParams.q,
  limit: 20,
});
const stats = await getImagingStats(activeProfile.id);
```

**Components**:
- `ImagingFilters` - Modality dropdown, search input
- `ViewToggle` - Grid/List view switcher
- `ImagingList` - Grid or table based on view
- `ImagingCard` - Used in grid view
- `ImagingUploadDialog` - Multi-file upload modal
- `EmptyState` - No imaging message

**Behavior**:
- View toggle stores preference in searchParams (`?view=grid` or `?view=list`)
- Grid view shows cards with modality icon, body part, date, instance count
- List view shows data table with columns
- Click card/row → navigate to DICOM viewer
- Upload accepts multiple DICOM files

---

### `/dashboard/imaging/[id]`

**Purpose**: DICOM viewer for imaging study

**Data Requirements**:
```typescript
const study = await getImagingStudy(params.id); // Includes series + instances
const signedUrls = await Promise.all(
  study.series.flatMap(s => s.instances).map(i => getImagingSignedUrl(i.file_path))
);
```

**Components**:
- `DicomViewer` - DWV wrapper component
- `DicomToolbar` - Zoom, pan, window/level, invert, cine play/pause, reset
- `SeriesSelector` - Switch between series (thumbnails)
- `InstanceSlider` - Navigate slices
- `StudyMetadata` - Study info sidebar

**Behavior**:
- Viewer loads first instance on mount
- Toolbar controls: zoom in/out, pan, window/level, invert colors, play/pause (cine), reset
- Cine mode auto-scrolls through slices when playing
- Slider/scroll/mousewheel navigates through instances
- Series thumbnails allow switching between series
- Back button returns to imaging list

---

### `/dashboard/medications`

**Purpose**: List and manage medications

**Data Requirements**:
```typescript
const medications = await getMedications({
  profileId: activeProfile.id,
  isActive: searchParams.active === 'true' ? true : searchParams.active === 'false' ? false : undefined,
  search: searchParams.q,
});
const stats = await getMedicationStats(activeProfile.id);
```

**Components**:
- `MedicationFilters` - Active/Inactive/All toggle, search
- `ViewToggle` - Grid/List view switcher
- `MedicationsList` - Grid or table based on view
- `MedicationCard` - Used in grid view (default)
- `MedicationDialog` - Create/edit medication form
- `EmptyState` - No medications message

**Behavior**:
- View toggle stores preference in searchParams (`?view=grid` or `?view=list`)
- Grid view (default) shows cards with photo, name, dosage, toggle
- List view shows data table with columns
- Toggle switch calls `toggleMedicationActive` action
- Edit opens dialog with existing data
- Delete shows confirmation

---

### `/dashboard/family`

**Purpose**: Manage family member profiles

**Data Requirements**:
```typescript
const profiles = await getProfiles();
const canAddProfile = await checkProfileLimit();
```

**Components**:
- `ProfileCard` - Avatar, name, relationship, stats, actions
- `ProfileForm` - Create/edit profile dialog (existing)
- `AvatarUpload` - Upload avatar photo
- `AvatarPicker` - Select color for initials avatar

**Behavior**:
- Owner profile shows "You" badge, cannot be deleted
- Add button disabled if at profile limit (shows tooltip)
- Switch button calls `switchProfile` action
- Delete shows confirmation (non-owner only)

---

## Settings Pages

### `/settings` (redirect)

**Purpose**: Redirect to default settings page

**Behavior**: `redirect('/settings/profile')`

---

### `/settings/profile`

**Purpose**: Edit owner profile medical information

**Data Requirements**:
```typescript
const ownerProfile = await getActiveProfile();
```

**Components**:
- `SettingsNav` - Navigation tabs
- `ProfileSettingsForm` - Medical info form (allergies, conditions, notes)

**Behavior**:
- Form saves on submit
- Shows success/error toast

---

### `/settings/preferences`

**Purpose**: App preferences (theme)

**Components**:
- `SettingsNav` - Navigation tabs
- `PreferencesForm` - Theme selector

**Behavior**:
- Theme changes immediately
- Persists to localStorage

---

## Auth Pages

### `/forgot-password`

**Purpose**: Request password reset email

**Data Requirements**: None (public page)

**Components**:
- `ForgotPasswordForm` - Email input + submit
- Back to login link

**Behavior**:
- Submit calls `resetPassword` action
- Always shows success (prevents email enumeration)
- Link to return to login

---

### `/reset-password`

**Purpose**: Set new password after clicking email link

**Data Requirements**: Token from URL searchParams

**Components**:
- `ResetPasswordForm` - New password + confirm
- Back to login link

**Behavior**:
- Submit calls `updatePassword` action
- Success redirects to login
- Invalid/expired token shows error

---

## Layout Contracts

### Dashboard Layout (`/dashboard/layout.tsx`)

**Shared By**: All `/dashboard/*` routes

**Data Requirements**:
```typescript
const user = await getCurrentUser();
const profiles = await getProfiles();
const canAddProfile = await checkProfileLimit();
```

**Structure**:
```tsx
<SidebarProvider>
  <AppSidebar user={user} />
  <SidebarInset>
    <DashboardHeader
      profiles={profiles}
      activeProfile={user.activeProfile}
      canAddProfile={canAddProfile}
      title={/* from route */}
    />
    <main>{children}</main>
  </SidebarInset>
</SidebarProvider>
```

---

### Settings Layout (`/settings/layout.tsx`)

**Shared By**: All `/settings/*` routes

**Structure**:
```tsx
<div className="container py-6">
  <h1>Settings</h1>
  <SettingsNav />
  <div className="mt-6">{children}</div>
</div>
```

Note: Settings pages likely use dashboard layout as parent.
