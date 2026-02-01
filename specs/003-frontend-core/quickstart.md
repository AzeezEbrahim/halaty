# Quickstart: Frontend Core Development

**Feature**: 003-frontend-core
**Date**: 2026-01-30

## Prerequisites

1. **Node.js 20+** installed
2. **pnpm 9+** installed
3. **Supabase CLI** installed (`pnpm add -g supabase`)
4. Local Supabase running with migrations applied

## Initial Setup

### 1. Start Local Development

```bash
# From repository root
cd /Users/azeez/Desktop/Azeez/code/ideas/halaty

# Start Supabase (if not running)
pnpm db:start

# Install dependencies
pnpm install

# Start dev server
pnpm dev
```

### 2. Add New Dependencies

```bash
# Add DICOM viewer and toast notifications
pnpm add dwv sonner --filter web
```

### 3. Verify Environment

Ensure `.env.local` exists in `apps/web/` with:

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-local-anon-key
```

## Development URLs

- **Web App**: http://localhost:3000
- **Supabase Studio**: http://127.0.0.1:54323
- **API**: http://127.0.0.1:54321

## Key Files to Reference

### Existing Patterns

| Pattern | Example File | Use For |
|---------|--------------|---------|
| Server Action Form | `components/login-form.tsx` | All forms with server actions |
| Profile Dialog | `components/profile-form.tsx` | Create/edit dialogs |
| Data Table | `components/data-table.tsx` | List views |
| Dashboard Layout | `app/dashboard/page.tsx` | Layout extraction |

### Actions & Queries

| Feature | Actions | Queries |
|---------|---------|---------|
| Auth | `lib/actions/auth.ts` | `lib/queries/user.ts` |
| Profiles | `lib/actions/profile.ts` | `lib/queries/profile.ts` |
| Documents | `lib/actions/documents.ts` | `lib/queries/documents.ts` |
| Imaging | `lib/actions/imaging.ts` | `lib/queries/imaging.ts` |
| Medications | `lib/actions/medications.ts` | `lib/queries/medications.ts` |

## Common Tasks

### Create a New Page

```bash
# Example: Create documents page
mkdir -p apps/web/app/dashboard/documents
touch apps/web/app/dashboard/documents/page.tsx
touch apps/web/app/dashboard/documents/loading.tsx
```

Page template:

```tsx
// apps/web/app/dashboard/documents/page.tsx
import { getCurrentUser } from '@/lib/queries/user';
import { getDocuments } from '@/lib/queries/documents';
import { redirect } from 'next/navigation';

export default async function DocumentsPage() {
  const { user, activeProfile } = await getCurrentUser();

  if (!user || !activeProfile) {
    redirect('/login');
  }

  const documents = await getDocuments({ profileId: activeProfile.id });

  return (
    <div className="p-6">
      <h1>Documents</h1>
      {/* Content */}
    </div>
  );
}
```

### Create a Client Component

```tsx
// apps/web/components/documents/document-card.tsx
'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@workspace/ui/components/card';
import type { Document } from '@/lib/queries/documents';

interface DocumentCardProps {
  document: Document;
  onClick?: () => void;
}

export function DocumentCard({ document, onClick }: DocumentCardProps) {
  return (
    <Card className="cursor-pointer hover:bg-accent" onClick={onClick}>
      <CardHeader>
        <CardTitle>{document.title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          {document.document_date}
        </p>
      </CardContent>
    </Card>
  );
}
```

### Create a Form with Server Action

```tsx
'use client';

import { useActionState } from 'react';
import { Button } from '@workspace/ui/components/button';
import { Input } from '@workspace/ui/components/input';
import { createDocument } from '@/lib/actions/documents';

export function DocumentForm() {
  const [state, formAction, isPending] = useActionState(createDocument, null);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <Input name="title" placeholder="Document title" required />
        {state?.errors?.title && (
          <p className="text-sm text-destructive">{state.errors.title[0]}</p>
        )}
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? 'Saving...' : 'Save'}
      </Button>

      {state?.error && (
        <p className="text-sm text-destructive">{state.error}</p>
      )}
    </form>
  );
}
```

### Add Toast Notifications

```tsx
// In root layout after adding sonner
import { Toaster } from 'sonner';

export default function RootLayout({ children }) {
  return (
    <html>
      <body>
        {children}
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}

// In component
import { toast } from 'sonner';

// Success
toast.success('Document uploaded successfully');

// Error
toast.error('Failed to upload document');

// Promise-based
toast.promise(uploadFile(file), {
  loading: 'Uploading...',
  success: 'Uploaded!',
  error: 'Upload failed',
});
```

## Testing Checklist

Before marking a feature complete:

1. ✅ Page loads without errors
2. ✅ Data fetches from real database (no mocks)
3. ✅ Forms validate input correctly
4. ✅ Actions create/update/delete records
5. ✅ Loading states show during fetch
6. ✅ Error states display appropriately
7. ✅ Empty states show when no data
8. ✅ Mobile responsive (test at 375px)
9. ✅ Dark theme looks correct

## Commit Convention

```bash
# After completing a feature/component
git add .
git commit -m "feat(frontend): add documents list page

- Create documents page with filtering
- Add document-card component
- Add document-filters component
- Add loading skeleton

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"
```

## Troubleshooting

### "Cannot read property of undefined"
- Check if `getCurrentUser()` returns null
- Ensure redirect to login if not authenticated

### "File upload fails"
- Verify Supabase Storage bucket exists
- Check RLS policies allow insert
- Confirm file size under limit

### "Page not found (404)"
- Verify file is named `page.tsx` not `Page.tsx`
- Check route matches expected path
- Restart dev server after adding new routes

### "Hydration mismatch"
- Add `'use client'` directive to interactive components
- Avoid accessing browser APIs during SSR
- Use `useEffect` for client-only code
