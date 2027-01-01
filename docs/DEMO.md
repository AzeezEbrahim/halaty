# Put a live demo online

A public demo that anyone can open at `/demo`, without an account. It shows sample data, and nobody can change it.

It has **no database**. The sample data is part of the website, so the demo never pauses, costs nothing and needs no keys.

## Turn it on

In Vercel, go to your project's **Settings > Environment Variables** and add one variable:

| Name | Value |
| --- | --- |
| `DEMO_MODE` | `true` |

Deploy again, then open `/demo`. To turn it off, remove the variable and deploy again.

For a new Vercel project, first follow step 1 of the [free hosting guide](DEPLOY_VERCEL_FREE.md).

To try it on your computer, add `DEMO_MODE=true` to `apps/web/.env.local` and run `pnpm dev`.

**While it is on, the whole site is the demo.** Real accounts can't sign in, and your Supabase project isn't used.

## Useful links

- `/demo` opens the app.
- `/share/layla-demo` shows what a doctor sees.

## What works

Everything except changes: documents, lab charts, medications, family profiles, search, and the page a doctor sees. The AI chat shows one example conversation.

## Change the sample data

1. Run `./setup.sh` and change the demo account in your local app.
2. Run `pnpm demo:build`. It saves the account to `packages/supabase/src/demo/data.json`.
3. Commit that file.

It only copies the demo account, and only from a local Supabase. Never put real medical records in it: the file is public.

## How it works

[`packages/supabase/src/demo/backend.ts`](../packages/supabase/src/demo/backend.ts) answers the requests that the app normally sends to Supabase. If you add a feature that uses a new kind of query, the demo says what is missing. Add it there.
