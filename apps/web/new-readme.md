# apps/web — Next.js Web Application

> The main Halaty web app. Next.js 16 (App Router) + React 19 + Tailwind CSS + shadcn/ui.

## IMPORTANT — Read Before Changing Anything

- **Read CLAUDE.md at project root first** — it has the full tech stack, commands, and patterns.
- **Never guess imports** — always use `@workspace/` prefix for shared packages (`@workspace/ui`, `@workspace/supabase/server`, `@workspace/types/schemas`).
- **Never hardcode values** — all URLs, keys, limits come from env vars or DB. No exceptions.
- **Search before writing** — check `lib/actions/`, `lib/queries/`, `lib/constants/` for existing utilities before creating new ones.
- **Bilingual** — the app is Arabic + English. All user-facing strings MUST be in `messages/en.json` and `messages/ar.json`. Never hardcode text.

## What's Here

```
app/                          # Next.js App Router routes
├── dashboard/                # Protected routes (auth required)
│   ├── documents/            # Document upload, management, processing
│   ├── health-data/          # Lab results, vital signs, diagnoses
│   ├── medications/          # Medication tracking
│   ├── imaging/              # DICOM viewer (OHIF embedded)
│   ├── case-studies/         # Sharable case study wizard
│   ├── shares/               # Share link management
│   ├── voice-notes/          # Audio recording + transcription
│   ├── ai-assistant/         # AI chat interface
│   ├── family/               # Multi-profile management
│   ├── notifications/        # Notification center
│   ├── settings/             # Profile, billing, usage, preferences
│   ├── admin/                # Admin dashboard (email allowlist guard)
│   └── ai/sandbox/           # Pipeline debug tool (admin-only, 404 for others)
├── api/                      # API routes (see app/api/new-readme.md)
├── (auth)/                   # Auth pages: signup, login, 2fa, reset-password
├── pricing/                  # Public pricing page
├── contact/                  # Contact form
├── share/                    # Public share viewer (no auth needed)
└── layout.tsx                # Root layout

components/                   # React components (see components/new-readme.md)
lib/                          # Business logic (see lib/new-readme.md)
messages/                     # i18n: en.json, ar.json (~2500 keys each)
middleware.ts                 # Auth + 2FA route protection
```

## Auth Flow

1. User signs up → Supabase `auth.signUp()` → email OTP sent
2. User verifies → JWT stored in httpOnly cookie
3. `middleware.ts` refreshes JWT on every request
4. Server actions/routes call `supabase.auth.getUser()` to verify
5. RLS policies filter all DB queries by `auth.uid()`
6. 2FA: after password check, `halaty-2fa-pending` cookie set → redirect to `/2fa`

## Key Patterns

**Server Actions** (in `lib/actions/`):
- Every action: `'use server'` → `createServerClient()` → `getUser()` → Zod validate → execute
- Return `ActionResult<T>` from `@workspace/types/schemas`

**Data Fetching** (in `lib/queries/`):
- Server components call query functions directly
- Client components fetch via API routes or server actions

**Admin Access**:
- `ADMIN_EMAILS` env var (comma-separated)
- `isAdmin()` in `lib/queries/admin.ts` checks email against allowlist
- Admin layout at `app/dashboard/admin/layout.tsx` redirects non-admins

## Subscription Tiers

| | Free | Basic | Family |
|--|------|-------|--------|
| AI Chat | Blocked | Yes | Yes |
| Voice Chat | Blocked | Yes | Yes |
| Documents | 10 | 500 | 5000 |
| AI Credits/mo | 5 | 300 | 1000 |
| Storage | 500MB | 50GB | 200GB |

Tier limits defined in `supabase/schemas/core/30_functions.sql` → `get_tier_limits()`.
Credit costs: extraction=3, chat=1, voice=1/turn.

## Cross-References

- `lib/new-readme.md` — actions, queries, constants, AI tools
- `app/api/new-readme.md` — API route patterns
- `components/new-readme.md` — component organization
- `packages/new-readme.md` — shared packages (ui, supabase, types)
- `services/ai-v3/new-readme.md` — AI pipeline backend
- `supabase/new-readme.md` — database schemas
