# Halaty Development Guidelines

Auto-generated from all feature plans. Last updated: 2026-01-30

## Active Technologies
- TypeScript 5.7.3, Node.js (Next.js runtime) + Next.js 16, React 19, @supabase/ssr 0.6.1, @supabase/supabase-js 2.49.1, Zod 3.25, DWV 0.37.x (002-backend-api)
- Supabase (PostgreSQL 17 + Storage buckets) (002-backend-api)
- TypeScript 5.7.3, Next.js 16, React 19 + @workspace/ui (shadcn/ui), @workspace/supabase, @tabler/icons-react, next-themes, sonner, DWV 0.37.x (DICOM viewer), react-pdf (003-frontend-core)
- Supabase Storage (buckets: documents, imaging, avatars, medications) + PostgreSQL via Supabase (003-frontend-core)

- **Language**: TypeScript 5.7.3, PostgreSQL 17
- **Framework**: Next.js 16 + React 19
- **UI**: Tailwind CSS + shadcn/ui (nova theme)
- **Monorepo**: Turborepo + pnpm workspaces
- **Database**: Supabase (Auth, DB, Storage)
- **Packages**: @supabase/supabase-js, @supabase/ssr, zod

## Project Structure

```text
apps/
└── web/                    # Next.js 16 web app

packages/
├── ui/                     # shadcn/ui components
├── supabase/               # Supabase clients + types
├── types/                  # Shared TypeScript types + Zod schemas
├── eslint-config/          # ESLint configuration
└── typescript-config/      # TypeScript configs

supabase/
├── config.toml             # Supabase local config
├── seed.sql                # Development seed data
└── migrations/
    ├── core/               # Portable PostgreSQL migrations
    └── supabase-overlay/   # Supabase-specific (RLS, storage, auth)

specs/                      # Feature specifications
└── 001-foundation-database/
```

## Commands

```bash
# Development
pnpm dev                    # Start dev server
pnpm build                  # Build all packages
pnpm lint                   # Run linting

# Database
pnpm db:start               # Start Supabase local
pnpm db:stop                # Stop Supabase local
pnpm db:reset               # Reset and re-apply migrations
pnpm db:generate            # Generate TypeScript types

# Turborepo
turbo build --filter=web    # Build specific package
turbo dev --filter=web      # Dev specific package
```

## Code Style

- **TypeScript**: Strict mode, no `any` types
- **Components**: Function components with TypeScript
- **Imports**: Use `@workspace/` prefix for internal packages
- **Validation**: Zod schemas for all user input

## Constitution Principles

This project follows 8 core principles (see `.specify/memory/constitution.md`):

1. **Real Data First** - No mockups/hardcoded values
2. **Skills-Driven Development** - Use available skills/agents
3. **Thorough Implementation** - Complete, production-ready code
4. **Environment Configuration** - All secrets in `.env.example`
5. **Incremental Development** - Small, atomic commits
6. **Task Decomposition** - Break work into small tasks
7. **Context Refresh Protocol** - Read context after compaction
8. **Simplicity First** - Solo project, no over-engineering

## Recent Changes
- 003-frontend-core: Added TypeScript 5.7.3, Next.js 16, React 19 + @workspace/ui (shadcn/ui), @workspace/supabase, @tabler/icons-react, next-themes, sonner, DWV 0.37.x (DICOM viewer), react-pdf
- 002-backend-api: Added TypeScript 5.7.3, Node.js (Next.js runtime) + Next.js 16, React 19, @supabase/ssr 0.6.1, @supabase/supabase-js 2.49.1, Zod 3.25, DWV 0.37.x

- `001-foundation-database`: Database schema, shared packages, migrations

<!-- MANUAL ADDITIONS START -->
<!-- Add project-specific notes below this line -->

<!-- MANUAL ADDITIONS END -->
