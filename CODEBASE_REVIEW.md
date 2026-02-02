# Halaty Codebase Review (2026-02-01)

This report compares the implemented code against PRD-1/2/3 and the `frontend-ref/` specs only. PRD-4/5 are intentionally excluded per request.

## Scope & Sources (Local)
- PRDs: `PRD-1-FOUNDATION.md`, `PRD-2-BACKEND.md`, `PRD-3-FRONTEND.md`
- Frontend references: `frontend-ref/*.json`
- App code: `apps/web/**`
- Shared packages: `packages/supabase/**`, `packages/types/**`, `packages/ui/**`
- DB schema/migrations: `supabase/migrations/**`

## Current Features (Observed in Code)

### Foundation & Platform
- Monorepo with Turborepo + pnpm workspaces.
- Supabase schema + RLS + storage buckets + auth hooks (users/profiles/subscriptions/ai_credits/storage_usage).
- `packages/supabase` SSR + browser clients and middleware helpers.
- Shared Zod schemas and types in `packages/types`.

### Authentication & Accounts
- Email signup, login, password reset, change password.
- Auth callback route and route protection middleware.
- Internal `users` table wired via `external_auth_id` mapping.

### Profiles & Family
- Owner + family profile CRUD.
- Profile switching + avatar upload + color selection.
- Family list with per-profile counts.

### Documents
- Upload flow (client uploads, server action creates DB record).
- Listing + filters + grid/table views.
- Detail page with viewer + metadata edit + delete.
- OCR pipeline updates `documents.extracted_text` + `ai_summary` and inserts `lab_results`.
- Processing status UI with retry action.
- Processing jobs + AI credit deduction wired into OCR flow.

### Imaging (DICOM)
- Multi-file upload with client-side parsing.
- Duplicate detection on Study Instance UID.
- Listing + filters + grid/table views.
- Viewer pages (basic + advanced) and thumbnail + download routes.

### Medications
- CRUD + active/inactive toggle + filters.
- Optional photo upload.

### Settings
- Profile settings (demographics + medical info).
- Security page (password + phone).
- Subscriptions page (usage + tier display) driven by DB tier limits.

### Notifications
- Notification UI + notification list page.
- Server action for inserts uses service role and correct internal user IDs.

## Missing / Partial vs PRD-1/2/3 + frontend-ref

### Navigation & Layout
- **Breadcrumbs** are partially wired (context exists), but not rendered consistently across pages.
- **Global search** input is present but not wired to any backend query.
- **Language toggle / RTL** not implemented (frontend-ref expects it in Navbar).

### “My Records” vs current routing
- Frontend-ref defines `/app/my-records` with Documents + Imaging sub-pages and a top-level switcher.
- Current app uses `/dashboard/documents` and `/dashboard/imaging` as separate top-level pages (no unified records hub).

### Dashboard
- Frontend-ref expects a **combined “Recent Records” list**; current dashboard shows separate recent documents and imaging lists.
- Frontend-ref includes quick actions for case studies/sharing, which are out-of-scope here (PRD-4).

### Document Detail
- AI insights panel exists, but lacks “highlight source in document” and editable AI sections noted in frontend-ref.
- “Abnormalities” section is derived from lab results only; no explicit text abnormalities list.

### Imaging Detail
- Viewer exists, but **cine playback**, thumbnails strip, and AI analysis panel are not implemented.

### Medications
- Frontend-ref mentions AI-assisted name from photo; not implemented.

### Settings
- Preferences page is not implemented (only Profile/Subscription/Security).

## Quality / Implementation Notes (Issues & Risks)

### 1) Storage limits not enforced
- Limits exist in DB (`subscriptions`, `storage_usage`, `check_storage_limit()`), but uploads are not blocked when exceeding limits.
- Current server actions update usage after insert; they do not validate limits pre-insert.

### 2) OCR is still in-process
- OCR runs inside the web app process; large files may time out under load.
- `processing_jobs` is now used, but a worker/queue (pgboss) is still missing.

### 3) Client-side stats aggregation
- Document/Imaging stats aggregate in JS by fetching all rows.
- Should be replaced with SQL aggregates for performance at scale.

### 4) Subscription data split
- Tier limits are now read from DB, but pricing/feature copy still lives in UI.
- Consider moving plan presentation into a DB table or a single config source.

### 5) File size trust
- Server actions currently trust `fileSizeBytes` passed from the client.
- Safer: read storage metadata after upload and validate against limits.

## Recommended Changes (Prioritized)

### Phase 1 — Backend correctness & limits
1) Enforce storage limits using `check_storage_limit()` before inserting records; delete uploaded file if over limit.
2) Validate file size using storage metadata, not client-sent size.
3) Add SQL aggregate queries for document/imaging stats.

### Phase 2 — UX alignment (PRD-3 + frontend-ref)
4) Add a unified “My Records” hub with documents/imaging switcher, or update frontend-ref to match current routes.
5) Implement breadcrumbs consistently and wire global search to DB.
6) Add Settings > Preferences page (even if minimal).

### Phase 3 — Reliability
7) Move OCR to a background worker (pgboss/Edge Function) and update `processing_jobs` from worker.
8) Stream large imaging downloads (ZIP) to avoid memory spikes.

## Notes on Hardcoded Values & Enums
- Most file size/type constraints are centralized in `packages/supabase/src/storage/buckets.ts` and `apps/web/lib/storage/constraints.ts`.
- Remaining UI copy should be consolidated into a single config source (DB table or app config) to avoid drift.
