# Put a live demo online

A public demo that anyone can open at `/demo`, without an account. It shows sample data, and nobody can change it. It runs for free on Vercel and Supabase.

It uses **its own Supabase project**. Never point a demo at a database with real users.

## 1. Create a Supabase project

On [supabase.com/dashboard](https://supabase.com/dashboard), create a new project, for example `halaty-demo`. The free plan allows 2 active projects, and paused ones don't count. Keep the database password.

Under **Authentication > Sign In / Providers**, turn off **Allow new users to sign up**.

## 2. Fill it

```bash
cp .env.demo.example .env.demo
```

Fill in `.env.demo` from the new project, then run:

```bash
pnpm demo:cloud
```

This creates the tables, adds the sample data, locks the database, and checks that the lock works. It stops if the database has any user other than the demo account. It needs `psql`.

## 3. Set up the website

In Vercel, open the project, go to **Settings > Environment Variables**, and set these for Production:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_URL` | The demo project's address |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Its publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Its secret key |
| `TWO_FA_COOKIE_SECRET`, `SHARE_ACCESS_SECRET` | Two different random values, from `openssl rand -hex 32` |
| `DEMO_MODE` | `true` |
| `DEMO_USER_EMAIL`, `DEMO_USER_PASSWORD` | Same as in `.env.demo` |
| `REGISTRATION_OPEN` | `false` |

Deploy again, then open `/demo`.

For a new Vercel project, first follow steps 1 and 2 of the [free hosting guide](DEPLOY_VERCEL_FREE.md).

## What works

Everything except changes: documents, lab charts, medications, family profiles, and the page a doctor sees. The AI chat shows one example conversation. Reading new documents needs the AI service, which free hosting can't run.

## Keeping it awake

Supabase pauses free projects after a week without database activity. Visitors count as activity, and `/api/keepalive` also runs a few queries every day through Vercel Cron. To check it, open `/api/keepalive`: it should say `"ok": true`.

If the project does get paused, open it in the Supabase dashboard and resume it. Only a paid plan guarantees that it is never paused.

## How the lock works

[`supabase/demo/read-only.sql`](../supabase/demo/read-only.sql) makes the database refuse every change that comes through the Supabase API, whatever key is used. Only the sign-up waiting list still accepts new entries. To unlock it, run `DROP SCHEMA demo CASCADE;` in the SQL editor. Running `pnpm demo:cloud` again locks it.
