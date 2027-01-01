# Contributing to Halaty

Thanks for helping. Small fixes can go straight to a pull request. For bigger changes, open an issue first so we can agree on the approach.

## Set up

Follow the [quick start](README.md#quick-start). You get a working app with sample data.

## Before you open a pull request

```bash
pnpm typecheck
pnpm test
pnpm --filter web lint
```

## Good to know

- **Database changes:** read [supabase/README.md](supabase/README.md) first. Edit the files in `supabase/schemas/`.
- **Text in the app:** add it to both `apps/web/messages/en.json` and `apps/web/messages/ar.json`.
- **Test data:** never put real medical records in code, issues or screenshots. Use the demo account.
- **Secrets:** never commit keys. Add new settings to the matching `.env` example file, with no real value.

By contributing, you agree that your work is licensed under [AGPL-3.0](LICENSE).
