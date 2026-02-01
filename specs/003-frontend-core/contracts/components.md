# Component Contracts: Frontend Core

**Feature**: 003-frontend-core
**Date**: 2026-01-30

## Overview

This document defines the interface contracts for shared components: their props, behavior, and styling expectations.

---

## Shared Components

### EmptyState

**Location**: `components/empty-state.tsx`

**Purpose**: Display when a list has no items

```typescript
interface EmptyStateProps {
  icon?: React.ReactNode;        // Icon to display
  title: string;                 // Main message
  description?: string;          // Secondary message
  action?: {
    label: string;
    onClick: () => void;
  };
}
```

**Usage**:
```tsx
<EmptyState
  icon={<IconFile className="h-12 w-12" />}
  title="No documents yet"
  description="Upload your first medical document to get started"
  action={{ label: "Upload Document", onClick: () => setShowUpload(true) }}
/>
```

---

### ThemeToggle

**Location**: `components/theme-toggle.tsx`

**Purpose**: Switch between dark/light/system themes

```typescript
interface ThemeToggleProps {
  className?: string;
}
```

**Behavior**:
- Uses `useTheme` from next-themes
- Dropdown with three options: Light, Dark, System
- Shows current theme icon (Sun, Moon, Laptop)

---

### ViewToggle

**Location**: `components/view-toggle.tsx`

**Purpose**: Switch between grid (cards) and list (table) views

```typescript
interface ViewToggleProps {
  view: 'grid' | 'list';
  onViewChange: (view: 'grid' | 'list') => void;
  className?: string;
}
```

**Behavior**:
- Toggle button group with Grid and List icons
- Persists preference in URL searchParams or localStorage
- Used by Documents, Imaging, and Medications pages

---

### FileUploadProgress

**Location**: `components/file-upload-progress.tsx`

**Purpose**: Show upload progress for file uploads

```typescript
interface FileUploadProgressProps {
  fileName: string;
  progress: number;              // 0-100
  status: 'uploading' | 'success' | 'error';
  error?: string;
  onCancel?: () => void;
  onRetry?: () => void;
}
```

---

## Document Components

### DocumentCard

**Location**: `components/documents/document-card.tsx`

```typescript
interface DocumentCardProps {
  document: Document;
  onClick?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}
```

**Display**:
- Thumbnail (or format icon if no thumbnail)
- Title
- Document date
- Hospital name (if present)
- Format badge (PDF/JPG/PNG)

---

### DocumentFilters

**Location**: `components/documents/document-filters.tsx`

```typescript
interface DocumentFiltersProps {
  format?: 'pdf' | 'jpg' | 'png';
  search?: string;
  onFormatChange: (format: string | undefined) => void;
  onSearchChange: (search: string) => void;
}
```

**Elements**:
- Format select dropdown (All, PDF, JPG, PNG)
- Search input with debounce

---

### DocumentUploadDialog

**Location**: `components/documents/document-upload-dialog.tsx`

```typescript
interface DocumentUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}
```

**Form Fields**:
- File input (drag & drop zone)
- Title (required)
- Document date (required)
- Hospital name (optional)
- Doctor name (optional)
- Notes (optional, textarea)
- Tags (optional, multi-input)

**Behavior**:
1. User selects file
2. File validated (type, size)
3. File uploads to Supabase Storage (shows progress)
4. On upload success, form submits Server Action
5. On action success, dialog closes & list refreshes

---

### DocumentViewer

**Location**: `components/documents/document-viewer.tsx`

```typescript
interface DocumentViewerProps {
  url: string;                   // Signed URL
  format: 'pdf' | 'jpg' | 'png';
  title: string;
}
```

**Behavior**:
- PDF: Renders in `<iframe>` with browser PDF viewer
- JPG/PNG: Renders in `<img>` with zoom controls

---

### DocumentForm

**Location**: `components/documents/document-form.tsx`

```typescript
interface DocumentFormProps {
  document?: Document;           // For edit mode
  onSuccess?: () => void;
}
```

**Form Fields**: Same as upload dialog (minus file)

---

### DocumentsList

**Location**: `components/documents/documents-list.tsx`

```typescript
interface DocumentsListProps {
  documents: Document[];
  view: 'grid' | 'list';
  onDocumentClick: (id: string) => void;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
}
```

**Behavior**:
- Grid view: Renders `DocumentCard` components in responsive grid
- List view: Renders table with columns (Title, Format, Date, Hospital, Doctor, Actions)
- Handles empty state

---

## Imaging Components

### ImagingCard

**Location**: `components/imaging/imaging-card.tsx`

```typescript
interface ImagingCardProps {
  study: ImagingStudy & { seriesCount: number; instanceCount: number };
  onClick?: () => void;
  onDelete?: () => void;
}
```

**Display**:
- Modality icon (CT, MR, XR, US)
- Study description or "Untitled Study"
- Body part
- Study date
- Series/instance counts

---

### ImagingFilters

**Location**: `components/imaging/imaging-filters.tsx`

```typescript
interface ImagingFiltersProps {
  modality?: string;
  search?: string;
  availableModalities: string[];  // From stats
  onModalityChange: (modality: string | undefined) => void;
  onSearchChange: (search: string) => void;
}
```

---

### ImagingUploadDialog

**Location**: `components/imaging/imaging-upload-dialog.tsx`

```typescript
interface ImagingUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}
```

**Behavior**:
1. User selects multiple DICOM files
2. Files validated (DICOM headers)
3. Creates study record (or uses existing if same StudyInstanceUID)
4. Uploads each file, creates series/instance records
5. Shows progress for each file

---

### ImagingList

**Location**: `components/imaging/imaging-list.tsx`

```typescript
interface ImagingListProps {
  studies: (ImagingStudy & { seriesCount: number; instanceCount: number })[];
  view: 'grid' | 'list';
  onStudyClick: (id: string) => void;
  onDelete?: (id: string) => void;
}
```

**Behavior**:
- Grid view: Renders `ImagingCard` components in responsive grid
- List view: Renders table with columns (Study Date, Modality, Series, Images, Status, Actions)
- Handles empty state

---

### DicomViewer

**Location**: `components/imaging/dicom-viewer.tsx`

```typescript
interface DicomViewerProps {
  urls: string[];                // Signed URLs for all instances
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
}
```

**Behavior**:
- Wraps DWV library
- Loads images from URLs
- Supports zoom, pan, window/level
- Scroll/slider navigates instances

---

### DicomToolbar

**Location**: `components/imaging/dicom-toolbar.tsx`

```typescript
interface DicomToolbarProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onPan: () => void;
  onWindowLevel: () => void;
  onInvert: () => void;              // Toggle color inversion
  onPlayPause: () => void;           // Cine mode play/pause
  onReset: () => void;
  activeTool: 'zoom' | 'pan' | 'windowLevel';
  isPlaying: boolean;                // Cine playback state
  isInverted: boolean;               // Color inversion state
}
```

**Tools** (per frontend-ref):
- Zoom in/out
- Pan
- Window/Level adjustment
- Invert colors (toggle)
- Play/Pause (cine mode for slice navigation)
- Reset view

---

## Medication Components

### MedicationCard

**Location**: `components/medications/medication-card.tsx`

```typescript
interface MedicationCardProps {
  medication: Medication;
  onToggle?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}
```

**Display**:
- Photo (or pill icon placeholder)
- Name
- Dosage + frequency
- Active/Inactive badge
- Toggle switch

---

### MedicationFilters

**Location**: `components/medications/medication-filters.tsx`

```typescript
interface MedicationFiltersProps {
  activeFilter: 'all' | 'active' | 'inactive';
  search?: string;
  onActiveFilterChange: (filter: 'all' | 'active' | 'inactive') => void;
  onSearchChange: (search: string) => void;
}
```

---

### MedicationDialog

**Location**: `components/medications/medication-dialog.tsx`

```typescript
interface MedicationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  medication?: Medication;       // For edit mode
  onSuccess?: () => void;
}
```

**Form Fields**:
- Name (required)
- Dosage (optional)
- Frequency (optional)
- Start date (optional)
- End date (optional)
- Instructions (optional, textarea)
- Prescribed by (optional)
- Photo upload (optional)

---

### MedicationPhotoUpload

**Location**: `components/medications/medication-photo-upload.tsx`

```typescript
interface MedicationPhotoUploadProps {
  currentUrl?: string;
  onUpload: (url: string) => void;
  onRemove?: () => void;
}
```

---

### MedicationsList

**Location**: `components/medications/medications-list.tsx`

```typescript
interface MedicationsListProps {
  medications: Medication[];
  view: 'grid' | 'list';
  onMedicationClick: (id: string) => void;
  onToggle?: (id: string) => void;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
}
```

**Behavior**:
- Grid view: Renders `MedicationCard` components in responsive grid (default)
- List view: Renders table with columns (Name, Dosage, Frequency, Start Date, Profile, Status, Actions)
- Handles empty state

---

## Family/Profile Components

### ProfileCard

**Location**: `components/family/profile-card.tsx`

```typescript
interface ProfileCardProps {
  profile: ProfileWithStats;
  isOwner: boolean;
  isActive: boolean;
  onSwitch?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}
```

**Display**:
- Avatar (photo or color + initials)
- Name
- Relationship label
- Stats: documents, imaging, medications count
- "You" badge if owner
- "Active" badge if current

---

### AvatarUpload

**Location**: `components/family/avatar-upload.tsx`

```typescript
interface AvatarUploadProps {
  currentUrl?: string;
  onUpload: (url: string) => void;
  onRemove?: () => void;
}
```

---

### AvatarPicker

**Location**: `components/family/avatar-picker.tsx`

```typescript
interface AvatarPickerProps {
  selectedColor?: string;
  initials: string;
  onColorSelect: (color: string) => void;
}
```

**Colors**: Predefined palette of 8-10 colors

---

## Settings Components

### SettingsNav

**Location**: `components/settings/settings-nav.tsx`

```typescript
interface SettingsNavProps {
  className?: string;
}
```

**Links**:
- Profile (`/settings/profile`)
- Preferences (`/settings/preferences`)

---

### ProfileSettingsForm

**Location**: `components/settings/profile-settings-form.tsx`

```typescript
interface ProfileSettingsFormProps {
  profile: Profile;
  onSuccess?: () => void;
}
```

**Form Fields**:
- Allergies (multi-input)
- Chronic conditions (multi-input)
- Important notes for healthcare providers (textarea)

---

### PreferencesForm

**Location**: `components/settings/preferences-form.tsx`

```typescript
interface PreferencesFormProps {
  className?: string;
}
```

**Form Fields**:
- Theme selection (Light / Dark / System)

---

## Component Styling Guidelines

All components should:
1. Use shadcn/ui components from `@workspace/ui`
2. Use Tailwind CSS utilities for custom styling
3. Support dark mode via CSS variables
4. Be responsive (mobile-first)
5. Include loading states where appropriate
6. Handle error states gracefully
