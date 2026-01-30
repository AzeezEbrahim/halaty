# Quickstart: Backend API for Halaty Health Records

**Feature**: 002-backend-api
**Date**: 2026-01-30

## Prerequisites

- Node.js 18+ installed
- pnpm 8+ installed
- Docker installed (for Supabase local)
- PRD-1 complete (database, packages, migrations)

---

## 1. Environment Setup

```bash
# Clone and install dependencies
cd halaty
pnpm install

# Copy environment template
cp apps/web/.env.example apps/web/.env.local
```

Edit `apps/web/.env.local`:
```bash
# Supabase Local Development
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<from supabase start output>
SUPABASE_SERVICE_ROLE_KEY=<from supabase start output>

# App URL
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## 2. Start Supabase Local

```bash
# Start Supabase services (PostgreSQL, Auth, Storage)
pnpm db:start

# Apply migrations and seed data
pnpm db:reset

# Generate TypeScript types (if schema changed)
pnpm db:generate
```

Supabase Dashboard: http://127.0.0.1:54323
Inbucket (email testing): http://127.0.0.1:54324

---

## 3. Start Development Server

```bash
# Start Next.js dev server
pnpm dev

# Or start specific app
turbo dev --filter=web
```

App: http://localhost:3000

---

## 4. Verify Setup

### Test Auth Flow
1. Go to http://localhost:3000/signup
2. Create account with email/password
3. Check Inbucket for confirmation email: http://127.0.0.1:54324
4. Click confirmation link
5. Login at http://localhost:3000/login
6. Should redirect to dashboard

### Test Database
```bash
# Connect to local PostgreSQL
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres

# Check tables
\dt public.*

# Check users
SELECT * FROM users;
```

---

## 5. Project Structure

```
apps/web/
├── middleware.ts              # Route protection
├── app/
│   ├── auth/callback/route.ts # Email confirmation
│   ├── login/page.tsx
│   ├── signup/page.tsx
│   └── dashboard/
│       ├── page.tsx
│       ├── documents/
│       ├── imaging/
│       └── medications/
├── components/
│   ├── login-form.tsx
│   ├── signup-form.tsx
│   ├── document-upload.tsx
│   └── dicom-viewer.tsx
└── lib/
    ├── actions/              # Server Actions
    │   ├── auth.ts
    │   ├── profile.ts
    │   ├── documents.ts
    │   ├── imaging.ts
    │   └── medications.ts
    └── queries/              # Data fetching
        ├── user.ts
        ├── profile.ts
        ├── documents.ts
        ├── imaging.ts
        └── medications.ts

packages/
├── supabase/                 # Clients, middleware, storage
├── types/                    # Domain types, Zod schemas
└── ui/                       # shadcn/ui components
```

---

## 6. Key Files Reference

### Server Action Pattern
```typescript
// apps/web/lib/actions/auth.ts
'use server'

import { createServerClient } from '@workspace/supabase/server'
import { signInSchema } from '@workspace/types/schemas/auth'
import { redirect } from 'next/navigation'

export async function signIn(formData: FormData) {
  const parsed = signInSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })

  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors }
  }

  const supabase = await createServerClient()
  const { error } = await supabase.auth.signInWithPassword(parsed.data)

  if (error) {
    return { error: { _form: [error.message] } }
  }

  redirect('/dashboard')
}
```

### Query Pattern
```typescript
// apps/web/lib/queries/profile.ts
import { createServerClient } from '@workspace/supabase/server'
import type { Profile } from '@workspace/types'

export async function getProfiles(): Promise<Profile[]> {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('display_order')

  if (error) throw error
  return data ?? []
}
```

### Form Connection
```typescript
// apps/web/components/login-form.tsx
'use client'

import { signIn } from '@/lib/actions/auth'
import { useActionState } from 'react'

export function LoginForm() {
  const [state, formAction, pending] = useActionState(signIn, null)

  return (
    <form action={formAction}>
      <input name="email" type="email" required />
      {state?.error?.email && <p>{state.error.email[0]}</p>}

      <input name="password" type="password" required />
      {state?.error?.password && <p>{state.error.password[0]}</p>}

      <button type="submit" disabled={pending}>
        {pending ? 'Signing in...' : 'Sign In'}
      </button>

      {state?.error?._form && <p>{state.error._form[0]}</p>}
    </form>
  )
}
```

---

## 7. Common Commands

```bash
# Development
pnpm dev                    # Start all apps
pnpm build                  # Build all packages
pnpm lint                   # Run linting
pnpm format                 # Format with Prettier

# Database
pnpm db:start               # Start Supabase
pnpm db:stop                # Stop Supabase
pnpm db:reset               # Reset and reseed
pnpm db:generate            # Generate types

# Specific package
turbo dev --filter=web      # Only web app
turbo build --filter=@workspace/types  # Only types package
```

---

## 8. Troubleshooting

### Auth not working
- Check Supabase is running: `docker ps`
- Check environment variables in `.env.local`
- Check Inbucket for confirmation emails

### Types not found
- Run `pnpm db:generate` to regenerate types
- Run `pnpm install` to link workspace packages

### Storage upload fails
- Check bucket RLS policies in Supabase dashboard
- Verify path starts with `auth.uid()`
- Check file size limits

### DICOM viewer not loading
- DWV requires client-side rendering
- Check `ssr: false` in dynamic import
- Verify web workers in `public/assets/`

---

## 9. Testing Checklist

After implementing each phase, verify:

- [ ] `pnpm build` completes without errors
- [ ] Sign up creates user + profile + subscription
- [ ] Login redirects to dashboard with user data
- [ ] Protected routes redirect to login when unauthenticated
- [ ] Document upload stores file + creates record
- [ ] DICOM viewer displays imaging files
- [ ] Profile switching changes active context
- [ ] Medications can be added/edited/deleted
