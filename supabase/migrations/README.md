# DO NOT EDIT — Auto-generated migrations

The `.sql` files in this directory are **auto-generated** by the build script.
Any manual changes will be **overwritten** on the next build.

## How it works

```
supabase/schemas/core/*.sql      ──┐
                                   ├──▶  supabase/migrations/*.sql  (generated)
supabase/schemas/supabase/*.sql  ──┘
```

The build script (`supabase/scripts/build-migrations.sh`) copies numbered SQL
files from `schemas/core/` and `schemas/supabase/` into flat migration files
with a timestamp prefix. Running `pnpm db:build` regenerates all migrations.

## To add a new migration

1. Create a new numbered `.sql` file in the appropriate schema folder:
   - `supabase/schemas/core/` — tables, extensions, functions (portable SQL)
   - `supabase/schemas/supabase/` — RLS policies, storage, auth hooks, realtime (Supabase-specific)

2. Use the next available number (check both folders):
   ```
   core/01, core/02, core/03
   supabase/04, 05, 06, 07, 08, 09, 10
   ```

3. Rebuild migrations:
   ```bash
   pnpm db:build
   ```

4. Reset the local database to apply:
   ```bash
   pnpm db:reset
   ```

## Never do this

- Do **not** edit files in `supabase/migrations/` directly
- Do **not** add new `.sql` files to `supabase/migrations/` manually
- Both will be lost on the next `pnpm db:build`
