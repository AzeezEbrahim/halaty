# apps/web/app/api — API Routes

> All REST API endpoints. Each is a `route.ts` file with HTTP method handlers.

## IMPORTANT — Read Before Changing Anything

- **API routes skip middleware** — they handle their own auth. Don't assume auth is done for you.
- **Every route MUST verify auth** — call `supabase.auth.getUser()` or `requireAdmin()`.
- **Admin routes** under `/api/admin/*` use `requireAdmin()` from `lib/queries/admin.ts`.
- **Never return raw Supabase errors** — wrap in `Response.json({ error: '...' }, { status: N })`.
- **Credit checks** — any route that consumes AI resources MUST check/deduct credits.

## Route Map

### Chat & AI
| Route | Auth | Credits | Purpose |
|-------|------|---------|---------|
| `POST /api/chat` | JWT | 1/msg, blocks free | Text chat with LLM via LiteLLM |
| `POST /api/chat/voice-token` | JWT | checks balance, blocks free | LiveKit token + RoomAgentDispatch |
| `POST /api/chat/context-search` | JWT | no | RAG context lookup for chat |

### Documents
| Route | Auth | Purpose |
|-------|------|---------|
| `POST /api/documents/[id]/file` | JWT | Upload file to storage |
| `POST /api/documents/prefill` | JWT | Quick AI prefill suggestions |

### Search
| Route | Auth | Purpose |
|-------|------|---------|
| `GET /api/search` | JWT | Global search across all record types |

### Admin (admin email allowlist)
| Route | Auth | Purpose |
|-------|------|---------|
| `GET /api/admin/health` | admin | Service health (LiteLLM, Qwen3-ASR, LiveKit, Prefect) |
| `GET /api/admin/stats` | admin | Overview metrics (users, credits, docs) |
| `GET /api/admin/users` | admin | User list with subscriptions + credits |
| `GET/PATCH /api/admin/users/[id]` | admin | User detail + update tier/credits |
| `GET /api/admin/costs` | admin | LiteLLM spend + credit transactions |
| `GET/PATCH /api/admin/tables/[table]` | admin | Raw table browser with inline edit |

### Share (public, token-based)
| Route | Auth | Purpose |
|-------|------|---------|
| `GET /api/share/[token]` | token | Public share data |
| `GET /api/share/[token]/download/[docId]` | token | Download shared document |
| `GET /api/share/[token]/zip` | token | ZIP export of shared case study |
| `POST /api/share/chat` | token | Public chat on shared data |

### DICOMweb (OHIF viewer protocol)
| Route | Auth | Purpose |
|-------|------|---------|
| `GET /api/dicomweb/studies` | JWT or token | WADO-RS studies list |
| `GET /api/dicomweb/studies/[id]/series` | JWT or token | Series for study |
| `GET /api/dicomweb/...instances` | JWT or token | Instance metadata + pixel data |

### Billing
| Route | Auth | Purpose |
|-------|------|---------|
| `POST /api/webhooks/whop` | Whop signature | Billing webhooks (membership, payment) |
| `GET /api/billing/pricing` | public | Live plan prices from Whop API |

### AI Pipeline
| Route | Auth | Purpose |
|-------|------|---------|
| `GET /api/ai/pipeline-stats` | admin client | Pipeline job stats, layer timing, model costs |

## Auth Patterns

```typescript
// Standard JWT auth
const supabase = await createServerClient();
const { data: { user } } = await supabase.auth.getUser();
if (!user) return Response.json({ error: 'Auth required' }, { status: 401 });

// Admin auth
const guard = await requireAdmin();
if (guard) return guard; // returns 403

// Free tier block
const admin = await createAdminClient();
const { data: sub } = await admin.from('subscriptions').select('tier').eq('user_id', userId).single();
if (sub?.tier === 'free') return Response.json({ error: 'Requires paid plan' }, { status: 403 });
```

## Cross-References

- `lib/queries/admin.ts` — `isAdmin()`, `requireAdmin()`
- `lib/actions/ai-credits.ts` — `deductAiCredits()`, `refundAiCredits()`
- `services/ai-v3/new-readme.md` — AI service endpoints called from these routes
