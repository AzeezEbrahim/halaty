# packages — Shared Libraries

> Monorepo shared packages used by `apps/web` and each other.

## IMPORTANT — Read Before Changing Anything

- **Import with `@workspace/` prefix** — `@workspace/ui`, `@workspace/supabase/server`, `@workspace/types/schemas`.
- **Never import from `packages/` directly** — always use the workspace alias.
- **UI changes go in `packages/ui/`** — not in `apps/web/components/ui/`.
- **Type changes require `pnpm db:generate`** after schema changes.

## Packages

### `packages/ui/` — shadcn/ui Component Library

Base UI components configured with nova theme.

```
src/
├── components/ui/            # ~30 shadcn components (Button, Dialog, Table, etc.)
├── components/animate-ui/    # Animation wrappers
├── components/icons/         # Custom icons (SaudiRiyalIcon, etc.)
├── components/pricing-section.tsx  # Reusable pricing card component
├── components/frequency-toggle.tsx # Monthly/yearly toggle
├── hooks/                    # use-mobile, use-toast
├── lib/utils.ts              # cn() helper (clsx + twMerge)
└── styles/globals.css        # Theme variables, Tailwind base
```

**Usage:**
```typescript
import { Button } from '@workspace/ui/components/button';
import { cn } from '@workspace/ui/lib/utils';
```

### `packages/supabase/` — Supabase Client Wrapper

Three client types + generated types.

```
src/
├── client.ts                 # createBrowserClient() — client components
├── server.ts                 # createServerClient() — server components/actions
│                             # createAdminClient() — service role, bypasses RLS
├── middleware.ts              # createAuthMiddleware() — route protection
├── types/database.ts          # Generated types (DO NOT EDIT — run pnpm db:generate)
└── storage/buckets.ts         # Bucket names + path helpers
```

**Which client to use:**
| Context | Client | RLS |
|---------|--------|-----|
| Client component (browser) | `createBrowserClient()` | Yes |
| Server component / action | `createServerClient()` | Yes |
| Background job / admin | `createAdminClient()` | **Bypassed** |
| Middleware | `createAuthMiddleware()` | N/A |

**Usage:**
```typescript
import { createServerClient } from '@workspace/supabase/server';
import type { Database } from '@workspace/supabase/types';
```

**Regenerating types after schema changes:**
```bash
pnpm db:build && pnpm db:migration:up && pnpm db:generate
```

### `packages/types/` — Shared TypeScript Types + Zod Schemas

```
src/schemas/
├── auth.schema.ts            # loginSchema, signUpSchema
├── records.schema.ts         # Lab results, vital signs validation
├── medication.schema.ts      # Medication form validation
├── case-study.schema.ts      # Case study creation
├── profile.schema.ts         # Profile visibility preferences
└── index.ts                  # ActionResult<T> type + re-exports
```

**Usage:**
```typescript
import type { ActionResult } from '@workspace/types/schemas';
import { medicationSchema } from '@workspace/types/schemas';
```

### `packages/eslint-config/` — Shared ESLint Rules

### `packages/typescript-config/` — Shared TS Base Configs

## Cross-References

- `apps/web/new-readme.md` — the main consumer of these packages
- `supabase/new-readme.md` — schema changes that affect `packages/supabase/src/types/database.ts`
