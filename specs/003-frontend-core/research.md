# Research: Frontend Core

**Feature**: 003-frontend-core
**Date**: 2026-01-30
**Purpose**: Document library decisions, patterns, and technical choices

## Research Tasks Completed

### 1. DICOM Viewer Library Selection

**Decision**: Use DWV (DICOM Web Viewer) v0.37.x

**Rationale**:
- Already specified in PRD-3 and spec assumptions
- Pure JavaScript, works in browser without backend processing
- Supports zoom, pan, window/level, scroll through slices
- Active maintenance and MIT license
- Smaller bundle than Cornerstone.js alternatives

**Alternatives Considered**:
- Cornerstone.js: More feature-rich but heavier, requires more setup
- OHIF Viewer: Full PACS solution, overkill for MVP
- Custom implementation: Too complex for timeline

**Integration Approach**:
```bash
pnpm add dwv --filter web
```
- Wrap in Client Component with dynamic import (no SSR)
- Load DICOM files via signed URLs from Supabase Storage
- Basic toolbar: zoom in/out, pan, window/level presets, reset

### 2. PDF Viewer Selection

**Decision**: Use native browser PDF rendering via `<iframe>` or `<embed>`

**Rationale**:
- Simplest approach, zero dependencies
- All modern browsers have built-in PDF viewers
- Signed URLs from Supabase work directly
- No additional bundle size

**Alternatives Considered**:
- react-pdf: Adds ~500KB, custom rendering not needed
- pdf.js directly: More control but unnecessary complexity
- @react-pdf-viewer/core: Good but adds dependencies

**Integration Approach**:
```tsx
// For PDFs
<iframe src={signedUrl} className="w-full h-full" />

// For images (JPG/PNG)
<img src={signedUrl} alt={document.title} className="max-w-full" />
```

### 3. Theme Management

**Decision**: Use next-themes (already in nova theme setup)

**Rationale**:
- Standard for Next.js apps
- Handles system preference detection
- Prevents flash of unstyled content
- Works with shadcn/ui CSS variables

**Implementation**:
- ThemeProvider already in providers.tsx
- Add theme-toggle component using shadcn dropdown-menu
- Store preference in localStorage (default behavior)
- Options: "light", "dark", "system"

### 4. Toast Notifications

**Decision**: Use Sonner (recommended by shadcn/ui)

**Rationale**:
- Designed for React 18+/19
- Beautiful default styling
- Supports promise-based toasts for async operations
- Smaller than react-hot-toast

**Implementation**:
```bash
pnpm add sonner --filter web
```
- Add `<Toaster />` to root layout
- Use `toast()` function for notifications
- Success/error variants for action results

### 5. File Upload Pattern

**Decision**: Client-side upload to Supabase Storage with progress tracking

**Rationale**:
- Existing pattern in avatar upload
- Direct upload to storage is faster than through API
- XHR/fetch with progress events for large files
- Server Action creates database record after upload success

**Implementation Pattern**:
```typescript
// lib/utils/file-upload.ts
export async function uploadFile(
  file: File,
  bucket: string,
  path: string,
  onProgress?: (percent: number) => void
): Promise<{ url: string; error?: string }> {
  // Use XMLHttpRequest for progress events
  // Return public URL on success
}
```

### 6. Form Handling Pattern

**Decision**: Continue using useActionState with Server Actions

**Rationale**:
- Established pattern in login-form.tsx, profile-form.tsx
- Works with React 19
- Progressive enhancement (works without JS)
- Zod validation on both client and server

**Existing Pattern to Follow**:
```typescript
// Action returns ActionResult<T>
type ActionResult<T> = {
  success: boolean;
  error?: string;
  data?: T;
  errors?: Record<string, string[]>;
};

// Form uses useActionState
const [state, formAction, isPending] = useActionState(action, initialState);
```

### 7. Loading States Pattern

**Decision**: Use Suspense boundaries with loading.tsx files

**Rationale**:
- Next.js native pattern
- Skeleton components for perceived performance
- Consistent loading experience

**Implementation**:
- Create loading.tsx in each route directory
- Use shadcn/ui Skeleton component
- Match final layout structure

### 8. Component Organization

**Decision**: Feature-based folders under components/

**Rationale**:
- Matches existing app-sidebar.tsx, profile-form.tsx pattern
- Clear ownership of components
- Easy to find related components

**Structure**:
```
components/
├── documents/      # Document-related components
├── imaging/        # Imaging-related components
├── medications/    # Medication-related components
├── family/         # Profile/family components
├── settings/       # Settings components
└── [shared].tsx    # Shared components at root
```

## Existing Patterns to Preserve

### Data Fetching (Server Components)
```typescript
// Page fetches data directly
export default async function DocumentsPage() {
  const user = await getCurrentUser();
  const documents = await getDocuments({ profileId: user.activeProfile.id });
  return <DocumentsList documents={documents} />;
}
```

### Client Interactivity
```typescript
'use client';

export function DocumentUploadDialog({ onSuccess }: Props) {
  const [isPending, startTransition] = useTransition();
  // Handle upload, call server action, refresh
}
```

### Action Pattern
```typescript
// Server Action with validation
export async function createDocument(prevState: State, formData: FormData) {
  const validated = documentSchema.safeParse(/* ... */);
  if (!validated.success) return { errors: validated.error.flatten() };
  // Create record, revalidate path
  return { success: true };
}
```

## Dependencies to Add

```json
{
  "dependencies": {
    "dwv": "^0.37.0",
    "sonner": "^1.7.0"
  }
}
```

Note: next-themes should already be installed per providers.tsx.

## Reference File Alignment

Cross-checked plan against `/frontend-ref/*.json` specification files:

### Added Based on References
1. **Grid/List View Toggle**: All list pages (Documents, Imaging, Medications) support both views per refs
2. **DICOM Toolbar Enhancement**: Added invert colors and cine (play/pause) per `record-detail-imaging.json`

### Confirmed Out of Scope
Per spec, these ref features are deferred to PRD-4:
- Case Studies (`case-studies.json`, dashboard recent case studies)
- Shares (`shares.json`, `shared-study-public.json`)
- Global Search (navbar)
- Notifications (navbar)
- Language/RTL toggle (navbar)
- Subscription settings (`settings.json` subscription section)
- Security settings (`settings.json` security section)
- AI Analysis panels (document/imaging detail pages)

### Route Structure Decision
Refs use `/app/*` routes but existing codebase uses `/dashboard/*`. Keeping `/dashboard/*` for consistency with existing implementation.

## No Research Needed (Already Decided)

- **UI Components**: shadcn/ui (@workspace/ui)
- **Icons**: @tabler/icons-react (existing)
- **Styling**: Tailwind CSS (existing)
- **State**: React state + Server Actions (existing)
- **Routing**: Next.js App Router (existing)
- **Auth**: Supabase Auth (existing)
- **Storage**: Supabase Storage (existing)
