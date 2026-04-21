# @workspace/supabase

Centralized Supabase client factory and utilities for Halaty.

## Installation

This package is included in the monorepo. Add it to your package dependencies:

```json
{
  "dependencies": {
    "@workspace/supabase": "workspace:*"
  }
}
```

## Usage

### Browser Client (Client Components)

```typescript
import { createBrowserClient } from '@workspace/supabase/client';

export function useSupabase() {
  const supabase = createBrowserClient();

  // Use supabase client
  const { data, error } = await supabase
    .from('profiles')
    .select('*');
}
```

### Server Client (Server Components, Route Handlers)

```typescript
import { createServerClient } from '@workspace/supabase/server';

export async function getProfiles() {
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from('profiles')
    .select('*');

  return data;
}
```

### Admin Client (Bypass RLS)

```typescript
import { createAdminClient } from '@workspace/supabase/server';

// WARNING: Bypasses RLS. Use only in secure server contexts.
export async function adminOperation() {
  const supabase = await createAdminClient();

  // Full access to all data
}
```

### Middleware (Auth Session Refresh)

```typescript
// middleware.ts
import { updateSession } from '@workspace/supabase/middleware';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
```

### Protected Routes Middleware

```typescript
// middleware.ts
import { createAuthMiddleware } from '@workspace/supabase/middleware';

const authMiddleware = createAuthMiddleware({
  protectedRoutes: ['/dashboard', '/settings', '/profiles'],
  loginRoute: '/login',
  publicRoutes: ['/api/webhooks'],
});

export async function middleware(request: NextRequest) {
  return await authMiddleware(request);
}
```

### Database Types

```typescript
import type { Database } from '@workspace/supabase/types';

// Table row types
type User = Database['public']['Tables']['users']['Row'];
type Profile = Database['public']['Tables']['profiles']['Row'];

// Insert types
type UserInsert = Database['public']['Tables']['users']['Insert'];

// Enum types
type UserStatus = Database['public']['Enums']['user_status'];
```

### Storage Utilities

```typescript
import {
  STORAGE_BUCKETS,
  BUCKET_SIZE_LIMITS,
  getDocumentPath,
  validateFileSize,
  validateMimeType
} from '@workspace/supabase/storage';

// Get bucket name
const bucket = STORAGE_BUCKETS.DOCUMENTS; // 'documents'

// Generate storage path
const path = getDocumentPath(userId, profileId, documentId, 'pdf');
// 'user-123/profile-456/doc-789.pdf'

// Validate before upload
if (!validateFileSize(STORAGE_BUCKETS.DOCUMENTS, file.size)) {
  throw new Error('File too large');
}

if (!validateMimeType(STORAGE_BUCKETS.DOCUMENTS, file.type)) {
  throw new Error('Invalid file type');
}
```

## Environment Variables

Required environment variables:

```env
# Public (exposed to browser)
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Private (server-side only)
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

## Type Generation

Types are auto-generated from the database schema:

```bash
# Ensure Supabase is running
pnpm db:start

# Generate types
pnpm db:generate
```

This creates `packages/supabase/src/types/database.ts` with full TypeScript definitions for all tables, views, functions, and enums.

## Exports

| Export Path | Description |
|-------------|-------------|
| `@workspace/supabase` | All exports |
| `@workspace/supabase/client` | Browser client factory |
| `@workspace/supabase/server` | Server client factories |
| `@workspace/supabase/middleware` | Auth middleware helpers |
| `@workspace/supabase/types` | Database type definitions |
| `@workspace/supabase/storage` | Storage bucket utilities |

## Migration Workflow

See `supabase/README.md` for full migration documentation.

### Quick Reference

```bash
# Start local Supabase
pnpm db:start

# Reset database (re-apply all migrations)
pnpm db:reset

# Generate types after schema changes
pnpm db:generate

# Stop Supabase
pnpm db:stop
```

## For PRD-2 (Backend Development)

When starting backend development:

1. **Import clients**:
   ```typescript
   import { createServerClient } from '@workspace/supabase/server';
   import type { Database } from '@workspace/supabase/types';
   ```

2. **Import domain types** from `@workspace/types`:
   ```typescript
   import type { User, Profile, Document } from '@workspace/types';
   import { profileUpdateSchema } from '@workspace/types/schemas';
   ```

3. **Use storage helpers** for file operations:
   ```typescript
   import { STORAGE_BUCKETS, getDocumentPath } from '@workspace/supabase/storage';
   ```

4. **Reference data-model.md** in `specs/001-foundation-database/` for entity relationships and validation rules.

## File Structure

```
packages/supabase/
├── package.json
├── tsconfig.json
├── README.md
└── src/
    ├── index.ts           # Barrel export
    ├── client.ts          # Browser client
    ├── server.ts          # Server clients
    ├── middleware.ts      # Auth middleware
    ├── types/
    │   └── database.ts    # Auto-generated types
    └── storage/
        └── buckets.ts     # Storage utilities
```
