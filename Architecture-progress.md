# Halaty — Architecture & Progress

> Personal & family health records manager. Last updated: 2026-02-06

---

## Tech Stack

| Layer | Technology | Version |
|---|---|---|
| Language | TypeScript | 5.7.3 (root), ^5.9.3 (apps/web) |
| Framework | Next.js | 16.0.10 |
| UI Library | React | ^19.2.1 (web), ^19.1.1 (ui) |
| Styling | Tailwind CSS | ^4.1.17 (web), ^4.1.11 (ui) |
| Component Library | shadcn/ui (Radix primitives) | latest |
| Database | Supabase (PostgreSQL 17) | — |
| Auth | Supabase Auth | @supabase/ssr 0.6.1, @supabase/supabase-js 2.49.1 |
| Monorepo | Turborepo + pnpm workspaces | turbo 2.6.3, pnpm 10.4.1 |
| Validation | Zod | ^3.25.76 |
| Icons | @tabler/icons-react | ^3.36.1 |
| Animation | framer-motion (web) / motion (ui) | ^12.29.2 |
| Charts | Recharts | 2.15.4 |
| DICOM Viewer | @cornerstonejs/{core,tools,dicom-image-loader} | ^4.15.24 |
| DICOM Advanced Viewer | OHIF Viewer v3 (static build, same-origin) | v3.9.2 |
| DICOM Parsing | dicom-parser + dcmjs | 1.8.21, 0.49.1 |
| PDF Rendering | @react-pdf/renderer | ^4.3.2 |
| Tables | @tanstack/react-table | ^8.21.3 |
| Drag & Drop | @dnd-kit/{core,sortable,modifiers,utilities} | ^6.3.1 |
| i18n | Custom cookie-based locale (next-intl) | ^4.8.2 |
| Payments (planned) | Polar.sh | — |
| AI / OCR | GLM-OCR + GLM-4.7 (ZhipuAI, OpenAI-compatible) | — |

---

## Database — 18+ tables across 31 migrations

### Core Schema (20260130000001–000016)

| # | Migration | Purpose |
|---|---|---|
| 1 | `extensions.sql` | uuid-ossp, pgcrypto |
| 2 | `enums.sql` | record_type, share_status, etc. |
| 3 | `users.sql` | Users table |
| 4 | `profiles.sql` | Family member profiles |
| 5 | `documents.sql` | Medical documents |
| 6 | `imaging.sql` | Imaging studies, series, instances |
| 7 | `health_data.sql` | Lab results, vital signs |
| 8 | `case_studies.sql` | Case studies + items |
| 9 | `shares.sql` | Shares + access logs |
| 10 | `medications.sql` | Medications |
| 11 | `subscriptions.sql` | Subscriptions, AI credits, storage usage |
| 12 | `notifications.sql` | Notifications |
| 13 | `jobs.sql` | Processing jobs |
| 14 | `audit.sql` | Audit logs |
| 15 | `functions_core.sql` | Core DB functions |
| 16 | `triggers.sql` | Database triggers |

### Supabase Overlay (20260130001001–001013)

| # | Migration | Purpose |
|---|---|---|
| 17 | `rls_enable.sql` | Enable RLS on all tables |
| 18 | `rls_users.sql` | User RLS policies |
| 19 | `rls_profiles.sql` | Profile RLS policies |
| 20 | `rls_records.sql` | Document/imaging RLS |
| 21 | `rls_case_studies.sql` | Case study RLS |
| 22 | `rls_medications.sql` | Medication RLS |
| 23 | `rls_subscriptions.sql` | Subscription RLS |
| 24 | `storage_buckets.sql` | Storage bucket config |
| 25 | `storage_policies.sql` | Storage RLS policies |
| 26 | `auth_hooks.sql` | Auth hooks |
| 27 | `functions_supabase.sql` | Supabase-specific functions |
| 28 | `medication_attachments.sql` | Medication attachments |
| 29 | `expand_document_formats.sql` | Extended document formats |

### Additional Migrations

| # | Migration | Purpose |
|---|---|---|
| 30 | `update_storage_mime_types.sql` | MIME type updates |
| 31 | `add_series_description.sql` | DICOM series description field |
| 32 | `dicom_metadata_cache.sql` | DICOM metadata cache + SOP Class UID on instances |

### Storage Buckets

| Bucket | Max Size | Allowed Types |
|---|---|---|
| `avatars` | 5 MB | PNG, JPEG, WebP |
| `documents` | 50 MB | PDF + all images |
| `imaging` | 100 MB | DICOM + JPEG/PNG |
| `medications` | 10 MB | PNG, JPEG, WebP |
| `thumbnails` | 1 MB | PNG, JPEG, WebP |

---

## Features Assessment

### Fully Implemented (MVP-ready)

- **Auth** — signup, login, password reset, OTP verification, OAuth callback, email/phone change
- **Dashboard home** — welcome header, quick actions, recent documents/imaging/lab results
- **Documents** — upload, list/grid view, detail, edit, delete, bulk delete, filters (format, date, tags, hospital, doctor), thumbnail, OCR processing
- **Imaging** — upload DICOM, list/grid view, detail (inline OHIF viewer + compact metadata header), edit, delete, modality filter, date filters, series/instances hierarchy, OHIF v3 viewer embedded inline on detail page + dedicated fullscreen route, FDA/medical disclaimer
- **Medications** — CRUD, photo upload, active/inactive toggle, filters, bulk delete
- **Family profiles** — create, edit, delete, avatar upload/crop, profile switcher, drag-to-reorder, medical info, per-profile stats
- **Settings: Profile** — user profile edit form
- **Settings: Security** — password change, phone number management
- **Settings: Preferences** — language (en/ar), theme (light/dark/system)
- **Landing page** — hero with gravity-effect floating icons, shared profile preview, bento feature grid (8+ cards), DICOM viewer preview, CTA sections, footer
- **Pricing page** — three-tier comparison (Free/Basic/Family), frequency toggle (monthly/yearly)
- **Notification center** — list, mark read, mark all read, dismiss, delete
- **i18n** — English + Arabic, ~1,478 translation keys each, RTL via Tailwind `rtl:` variants + Radix DirectionProvider
- **Sidebar navigation** — collapsible, profile switcher, nav sections
- **Breadcrumbs** — context-aware breadcrumb navigation
- **Global search** — cross-entity search (documents, imaging, medications, case studies)

### Partially Implemented (code exists, needs work)

- **Case Studies** — list, create, edit, detail, delete, duplicate, item management (record selection wizard in new/edit needs testing)
- **Shares** — create, list, detail, revoke, delete, copy link, regenerate token, password protection, QR code, PDF download; public share page (`/s/[token]`) with expired/revoked/not-found states
- **Health Data** — lab results display, trend charts, vital signs, stats — but data only comes from AI OCR extraction (no manual entry UI)
- **AI / OCR** — two-stage pipeline: GLM-OCR (text extraction) → GLM-4.7 (biomarker analysis), processing jobs, credit deduction — needs real API key and field mapping validation
- **Billing** — current plan display, change plan page — Polar.sh integration not connected, invoices are mock
- **Usage** — storage breakdown, AI credits display — functional but tied to subscription which isn't payment-connected
- **DICOM advanced viewer** — OHIF v3 built from source, served as static files at `/ohif/`, embedded inline on imaging detail page via iframe (no separate "Open Viewer" step), dedicated fullscreen `/viewer` route as fallback, DICOMweb API endpoints (QIDO-RS + WADO-RS + WADO-URI), Halaty branding, cookie + bearer token auth — needs end-to-end testing with real DICOM files

### Not Implemented

- Admin dashboard (no admin pages or admin role)
- Polar.sh payment integration (env vars defined, no webhook handlers or checkout flow)
- AI chat/assistant (placeholder "Coming Soon" page only)
- Mobile app / camera scan
- SEO (no meta tags, sitemap, robots.txt)
- Security hardening (no rate limiting, CSRF, Cloudflare)
- E2E tests, unit tests
- Documentation / help pages, contact support
- Legal pages (privacy policy, terms of service — links in footer but no pages)
- Blog (link in footer but no page)
- Doctor/hospital name autocomplete/caching
- Onboarding guide / demo data for new users
- CI/CD pipelines, GitHub workflows
- Logging (Sentry), analytics (PostHog, Vercel, Google)

---

## API Routes — 17 endpoints

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/documents/[id]/thumbnail` | Document thumbnail |
| GET | `/api/imaging/[id]/download` | Download DICOM study |
| GET | `/api/imaging/[id]/thumbnail` | Imaging thumbnail |
| GET | `/api/imaging/instance/[instanceId]` | Single DICOM instance |
| GET | `/api/medications/[id]/photo` | Medication photo |
| GET | `/api/s/[token]` | Public share data |
| POST | `/api/s/[token]/verify-password` | Verify share password |
| POST | `/api/s/[token]/log-access` | Log share access |
| GET | `/api/s/[token]/download-pdf` | Download share as PDF |
| GET | `/api/search` | Global search |
| GET | `/api/dicomweb/studies` | QIDO-RS: Search studies |
| GET | `/api/dicomweb/studies/[studyUID]/series` | QIDO-RS: Search series |
| GET | `/api/dicomweb/studies/.../instances` | QIDO-RS: Search instances |
| GET | `/api/dicomweb/studies/.../metadata` | WADO-RS: Series metadata (DICOM JSON) |
| GET | `/api/dicomweb/studies/.../instances/[uid]` | WADO-RS: Instance retrieval |
| GET | `/api/dicomweb/wado` | WADO-URI: DICOM P10 file retrieval |
| POST | `/api/dicomweb/token` | DICOMweb auth token for OHIF viewer |

---

## Server Actions — 12 modules, ~70+ functions

| Module | Key Functions |
|---|---|
| `auth.ts` | signUp, signIn, signOut, resetPassword, updatePassword, verifyOtp, changePassword, updateEmail, updatePhone |
| `documents.ts` | createDocument, updateDocument, deleteDocument, bulkDeleteDocuments, getDocumentDeletionImpact |
| `imaging.ts` | createImagingStudy, updateImagingStudy, uploadImagingInstance, deleteImagingStudy, createImagingSeriesAndInstances |
| `medications.ts` | createMedication, updateMedication, toggleMedicationActive, deleteMedication, uploadMedicationPhoto |
| `profile.ts` | createProfile, updateProfile, deleteProfile, switchProfile, uploadAvatar, removeAvatar |
| `case-studies.ts` | createCaseStudy, updateCaseStudy, deleteCaseStudy, bulkDeleteCaseStudies, addItem, removeItem, reorderItems, duplicateCaseStudy |
| `shares.ts` | createShare, updateShare, revokeShare, regenerateShareLink, deleteShare, verifySharePassword, logShareAccess |
| `notifications.ts` | createNotification, markAsRead, markAllAsRead, dismissNotification, clearDismissed |
| `subscription.ts` | updateSubscriptionTier (dev only) |
| `ai-credits.ts` | deductAiCredits |
| `process-document.ts` | processDocumentWithOCR, retryDocumentProcessing |
| `processing-jobs.ts` | Background job management |

---

## Queries — 12 modules, ~40+ functions

| Module | Key Functions |
|---|---|
| `user.ts` | getCurrentUser, getSafeAuthUser |
| `profile.ts` | getProfiles, getProfile, getActiveProfile, getProfileWithStats, checkProfileLimit |
| `documents.ts` | getDocuments, getDocument, getDocumentStats, getDocumentSignedUrl, getLabResultsForDocument, getLabResultsForProfile |
| `imaging.ts` | getImagingStudies, getImagingStudy, getImagingStats, getImagingSignedUrl, checkDuplicateStudy |
| `medications.ts` | getMedications, getMedication, getMedicationStats |
| `case-studies.ts` | getCaseStudies, getCaseStudy, getCaseStudyWithItems, getCaseStudyWithDetails, checkCaseStudyLimit, getCaseStudyStats |
| `shares.ts` | getShares, getShare, getShareWithAnalytics, getShareAccessLogs, getShareByToken, checkShareLimit, getShareStats |
| `health-data.ts` | getLabResults, getUniqueTestNames, getLabTrends, getVitalSigns, getHealthDataStats |
| `notifications.ts` | getNotifications, getUnreadNotificationCount, markNotificationAsRead, dismissNotification |
| `subscription.ts` | getUserSubscription, getTierLimits |
| `usage.ts` | getStorageUsage, getAiCredits |
| `search.ts` | globalSearch |

---

## Zod Schemas (`packages/types/src/schemas/`)

| File | Schemas |
|---|---|
| `auth.schema.ts` | signUp, signIn, resetPassword, changePassword, phone/email update |
| `user.schema.ts` | userInsert, userUpdate, userStatus |
| `profile.schema.ts` | profileInsert, profileUpdate, profileMedicalInfo + enums (profileType, gender, relationship, bloodType, avatarColor) |
| `records.schema.ts` | documentInsert/Update, imagingStudyInsert/Update, labResultInsert/Update, vitalSignInsert/Update + enums (recordType, documentFormat, imagingModality, processingStatus, vitalType) |
| `medication.schema.ts` | medicationInsert, medicationUpdate, medicationToggleActive |
| `case-study.schema.ts` | caseStudyInsert/Update, caseStudyItemInsert, shareInsert/Update, shareVerifyPassword + enums (shareStatus, sharedVia) |

---

## File Tree (simplified)

```
halaty/
├── apps/
│   └── web/
│       ├── app/
│       │   ├── api/
│       │   │   ├── dicomweb/                    # DICOMweb API (7 routes)
│       │   │   │   ├── auth.ts                  # Cookie + Bearer token auth
│       │   │   │   ├── token/                   # POST: Generate viewer JWT
│       │   │   │   ├── wado/                    # GET: WADO-URI (DICOM P10 files)
│       │   │   │   └── studies/[studyUID]/series/[seriesUID]/{metadata,instances/[uid]}
│       │   │   ├── documents/[id]/thumbnail/
│       │   │   ├── imaging/[id]/{download,thumbnail}/
│       │   │   ├── imaging/instance/[instanceId]/
│       │   │   ├── medications/[id]/photo/
│       │   │   ├── s/[token]/{verify-password,log-access,download-pdf}/
│       │   │   └── search/
│       │   ├── auth/callback/
│       │   ├── dashboard/
│       │   │   ├── ai-assistant/
│       │   │   ├── case-studies/{[id]/edit, new}/
│       │   │   ├── documents/[id]/
│       │   │   ├── family/
│       │   │   ├── health-data/
│       │   │   ├── imaging/[id]/viewer/
│       │   │   ├── medications/
│       │   │   ├── notifications/
│       │   │   ├── settings/{billing/change-plan, profile, security, usage}/
│       │   │   └── shares/{[id], new}/
│       │   ├── pricing/
│       │   ├── reset-password/
│       │   ├── s/[token]/                    # Public share page
│       │   ├── signup/
│       │   ├── layout.tsx
│       │   └── page.tsx                      # Landing page
│       ├── components/
│       │   ├── auth/auth-form.tsx
│       │   ├── case-studies/                 # 3 components
│       │   ├── dashboard/                    # 4 components (quick actions, recent lists)
│       │   ├── documents/                    # 8 components
│       │   ├── family/                       # 7 components
│       │   ├── imaging/                      # 10 components
│       │   ├── medications/                  # 6 components
│       │   ├── providers/                    # 4 providers (locale, search, dashboard, theme)
│       │   ├── settings/                     # 4 components
│       │   ├── shares/                       # 2 components + public/ (7 components)
│       │   ├── app-sidebar.tsx
│       │   ├── breadcrumb-{context,nav}.tsx
│       │   ├── bulk-actions-bar.tsx
│       │   ├── confirm-dialog.tsx
│       │   ├── dashboard-header.tsx
│       │   ├── empty-state.tsx
│       │   ├── global-search.tsx
│       │   ├── language-switcher.tsx
│       │   ├── list-toolbar.tsx
│       │   ├── nav-{main,secondary,user}.tsx
│       │   ├── navigation-progress.tsx
│       │   ├── notification-center.tsx
│       │   ├── phone-input.tsx
│       │   ├── profile-{form,switcher}.tsx
│       │   ├── site-header.tsx
│       │   └── view-toggle.tsx
│       ├── lib/
│       │   ├── actions/                      # 12 server action modules
│       │   ├── ai/{config,index,ocr}.ts
│       │   ├── constants/                    # 10 constant files
│       │   ├── hooks/use-persisted-state.ts
│       │   ├── i18n/{config,server}.ts
│       │   ├── queries/                      # 12 query modules
│       │   ├── storage/{constraints,usage}.ts
│       │   └── utils/{avatar,dicom-parser,file-upload}.ts
│       ├── messages/{en,ar}.json             # ~1,478 lines each
│       ├── public/ohif/                         # OHIF v3 static build
│       └── package.json
├── apps/
│   └── viewer/                                  # OHIF build system
│       ├── config/halaty.js                     # OHIF runtime config
│       ├── build.sh                             # Clone + build OHIF from source
│       └── .ohif-source/                        # OHIF v3.9.2 source (gitignored)
├── packages/
│   ├── ui/                                   # 45+ shadcn/ui components
│   │   └── src/
│   │       ├── components/                   # Radix-based UI primitives
│   │       ├── hooks/
│   │       ├── lib/utils.ts
│   │       └── styles/globals.css
│   ├── supabase/                             # Supabase client wrapper
│   │   └── src/
│   │       ├── client.ts
│   │       ├── server.ts                     # createServerClient, createAdminClient
│   │       ├── middleware.ts
│   │       ├── storage/buckets.ts            # Bucket config + validation
│   │       └── types/database.ts             # Generated DB types
│   ├── types/                                # Shared types + Zod schemas
│   │   └── src/schemas/                      # 6 schema files
│   ├── eslint-config/
│   └── typescript-config/
├── supabase/
│   ├── config.toml
│   ├── seed.sql
│   └── migrations/                           # 31 migration files
├── turbo.json
├── pnpm-workspace.yaml
└── package.json
```

---

## Key Architectural Patterns

| Pattern | Implementation |
|---|---|
| **Server/client split** | `page.tsx` (server: data fetching) + `page-client.tsx` (client: interactivity) |
| **RLS everywhere** | All queries use authenticated Supabase client; admin client only for public/bypass operations |
| **Type safety** | Zod schemas validate all user input at system boundaries |
| **i18n** | Cookie-based locale, `useLocale()` hook (client), `getTranslations()` (server), RTL via Tailwind `rtl:` variants |
| **Storage** | Signed URLs with 1-hour expiry, file validation (size + MIME + extension) per bucket |
| **Async processing** | Background OCR with processing_jobs table for progress tracking |
| **Subscription limits** | RPC-based limit checks before create operations (profiles, case studies, shares) |
| **View modes** | List/grid toggle with localStorage persistence |
| **Bulk operations** | Multi-select + bulk delete across documents, imaging, medications, case studies |
| **Error boundaries** | Loading states (`loading.tsx`) and error boundaries (`error.tsx`) per route |
| **OHIF Viewer** | Static OHIF v3 build at `/ohif/`, embedded inline on imaging detail page via iframe, dedicated fullscreen `/viewer` route as fallback, DICOMweb API (QIDO-RS + WADO-RS + WADO-URI), WADO-URI mode for pixel data, same-origin serving (no CORS), Halaty branding via `whiteLabeling.createLogoComponentFn` |
| **DICOMweb API** | 7 endpoints translating Supabase DB → DICOM JSON, auth via cookies (same-origin) + Bearer token (OHIF), metadata parsed from DICOM files on demand |

---

## Summary Stats

| Metric | Count |
|---|---|
| Database migrations | 32 |
| Database tables | 18+ |
| Storage buckets | 5 |
| API routes | 17 |
| Server action modules | 12 (~70+ functions) |
| Query modules | 12 (~40+ functions) |
| Zod schema files | 6 |
| App components | ~80+ |
| Shared UI components | 45+ |
| Translation keys | ~1,478 per language |
| Supported languages | 2 (English, Arabic) |
| Dashboard feature sections | 12 |
