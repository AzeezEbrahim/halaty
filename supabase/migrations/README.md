# Migrations

These migration files are **generated** by `pnpm db:build` from the source-of-truth schema files in `supabase/schemas/`.

**Do not edit these files directly** — they get overwritten on each build.

## For local development

You don't need migrations at all. Just edit `schemas/` and run:

```bash
pnpm db:reset      # Applies schemas directly via schema_paths in config.toml
pnpm db:generate   # Regenerate TypeScript types
```

## For production deployment

```bash
pnpm db:build      # Generate flat migration files from schemas/
pnpm db:push       # Push migrations to remote project
```
