# apps/web/lib — Business Logic

> Server actions, data queries, constants, hooks, AI integration, and utilities.

## IMPORTANT — Read Before Changing Anything

- **Server actions are in `actions/`** — they use `'use server'` and run on the server. They are NOT API routes.
- **Queries are in `queries/`** — pure data fetching, no mutations. Used by server components.
- **Constants are in `constants/`** — NEVER hardcode magic numbers. Check here first.
- **Always search existing code** before creating new files. There are 50+ files here — what you need probably exists.

## What's Here

```
actions/                      # Server actions (mutations)
├── auth.ts                   # Signup, login, logout, password reset, 2FA
├── documents.ts              # Upload, create, update, delete, reprocess
├── process-document.ts       # OCR trigger + credit deduction (BEFORE OCR)
├── imaging.ts                # DICOM upload, study management
├── medications.ts            # CRUD + AI extraction
├── case-studies.ts           # Create, update, manage items, export
├── shares.ts                 # Create share links, set passwords, revoke
├── voice-notes.ts            # Record, upload, delete, transcribe
├── chat.ts                   # Conversation CRUD, message history
├── profile.ts                # User settings, avatar, preferences
├── billing.ts                # Whop checkout, cancel, portal URLs
├── subscription.ts           # Tier management, webhook handling
├── ai-credits.ts             # deductAiCredits() + refundAiCredits()
├── check-limits.ts           # Pre-upload limit checks (docs, storage, imaging)
├── two-factor.ts             # 2FA enable/disable/verify
├── notifications.ts          # Mark read, dismiss
└── contact.ts                # Contact form submission

queries/                      # Data fetching (read-only)
├── user.ts                   # getCurrentUser() — the main auth+profile query
├── documents.ts              # Document list with filters, pagination
├── health-data.ts            # Lab results, vital signs, diagnoses
├── imaging.ts                # DICOM studies, series, instances
├── medications.ts            # Medication list
├── voice-notes.ts            # Voice note list + transcripts
├── search.ts                 # globalSearch() — full-text across all types
├── subscription.ts           # getUserSubscription(), tier limits
├── limits.ts                 # checkDocumentLimit(), checkStorageLimit(), getUserUsageSummary()
├── profile.ts                # getProfiles(), profile completion
├── notifications.ts          # getNotifications(), unread count
├── case-studies.ts           # Case study list + items
├── shares.ts                 # Share list + access logs
├── admin.ts                  # isAdmin(), requireAdmin() — email allowlist guard
└── billing.ts                # Invoice history, payment methods

constants/                    # Configuration values
├── ai.ts                     # AI_CREDITS_PER_EXTRACTION=3, AI_CREDITS_PER_CHAT=1
├── pricing.ts                # Tier prices (SAR), display helpers, SAR_TO_USD conversion
├── whop.ts                   # Whop plan ID mapping (from env vars)
├── storage-keys.ts           # localStorage key names
├── entity-icons.ts           # Icon mappings for record types
└── ...

ai/                           # AI chat integration
├── tools.ts                  # 13 health data tools (searchHealthRecords, getLabResults, etc.)
├── prompt-variables.ts       # buildSystemPrompt() — loads template + injects profile data
├── config.ts                 # AI model configuration

hooks/                        # Client-side hooks
├── use-plan-pricing.ts       # Fetch live prices from Whop API
└── use-persisted-state.ts    # localStorage-backed state

utils/                        # Pure utility functions
├── avatar.ts                 # Avatar URL generation
├── over-limit.ts             # getOverLimitStatus() — checks all limits
├── profile-completion.ts     # Profile completion percentage
└── ...
```

## Key Patterns

**Credit Deduction** (`ai-credits.ts`):
```typescript
// Deduct — calls deduct_ai_credits() SQL function via RPC
const result = await deductAiCredits({ userId, credits: 3, operation: 'extraction', referenceId: docId });
if (!result.success) return { error: 'Insufficient credits' };

// Refund — for when OCR fails after pre-deduction
await refundAiCredits({ userId, credits: 3, operation: 'extraction', referenceId: docId });
```

**Limit Checking** (`check-limits.ts` + `limits.ts`):
```typescript
// Server-side check before allowing upload
const { canUpload, reason } = await checkUploadLimits(profileId);
if (!canUpload) return { error: reason };
```

**AI Tools** (`ai/tools.ts`):
- 13 tools pre-executed server-side before LLM call (not during streaming)
- Each tool queries Supabase directly via admin client
- Tool results injected into context before calling LLM

## Common Mistakes

- Don't use `createBrowserClient()` in server actions — use `createServerClient()`
- Don't forget `'use server'` at the top of action files
- Don't return Supabase response objects directly — always destructure `{ data, error }`
- Don't skip credit checks — every AI operation MUST deduct credits
- Don't hardcode tier limits — always query from `get_tier_limits()` or `subscriptions` table

## Cross-References

- `apps/web/new-readme.md` — app overview
- `packages/new-readme.md` — Supabase client types, Zod schemas
- `supabase/new-readme.md` — SQL functions called by these actions
