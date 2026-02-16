# Halaty AI Credits -- Pricing Model

## Overview

AI credits are the currency for all AI-powered operations in Halaty.
Users receive a monthly allocation based on their subscription tier.
Credits reset at the start of each billing period.

## Operations and Credit Costs

| Operation | Credits | What Happens | Real Cost |
|-----------|---------|--------------|-----------|
| **Document Extraction** | 3 | OCR + LLM structured extraction + normalization + embeddings | ~$0.03-0.08 |
| **Chat Message** | 1 | Query embedding + vector search + LLM response with citations | ~$0.01-0.03 |
| **Terminology Lookup** | 0 | Static catalog lookup + optional LLM fallback | ~$0.001 (free) |

### Why Extraction Costs 3 Credits

A single document extraction runs this pipeline:

1. **GLM-OCR** -- self-hosted GPU inference (~$0.002/page)
2. **LLM extraction** -- structured JSON extraction of all health entities (~$0.02-0.06)
3. **Normalization** -- static catalog lookup (free) + LLM fallback for unknown terms (~$0.00-0.01)
4. **Embeddings** -- text chunking + canonical fact sentences + OpenAI embedding API (~$0.0004)
5. **DB writes** -- lab_results, vital_signs, medications, extraction_sources, document_embeddings

This is the heaviest pipeline. It touches GPU, multiple LLM calls, and generates
all the structured data that powers the rest of the platform.

### Why Chat Costs 1 Credit

A chat message runs:

1. **Query embedding** -- embed user question (~$0.00001, negligible)
2. **Vector search** -- pgvector similarity search (free, runs in DB)
3. **LLM response** -- system prompt + 10 retrieved chunks + conversation history + user message (~$0.01-0.03)

Single LLM call, no GPU, no heavy processing.

### Why Terminology Lookup Is Free

- Static catalog lookup is O(1) in-memory, zero API cost
- LLM fallback happens rarely (only for terms not in the 87-test catalog)
- Keeping it free encourages usage and improves the normalization cache over time
- Results are cached in `terminology_cache` table, so repeated lookups never hit the LLM

## Monthly Allocations by Tier

| Tier | Price | Credits/mo | ~Documents | ~Chat Messages | ~Mixed Usage |
|------|-------|------------|------------|----------------|--------------|
| **Free** | 0 SAR | 20 | 6 | 20 | 4 docs + 8 chats |
| **Basic** | 49 SAR/mo | 300 | 100 | 300 | 60 docs + 120 chats |
| **Family** | 99 SAR/mo | 1000 | 333 | 1000 | 200 docs + 400 chats |

Yearly plans get the same credits (discount is on price, not allocation).

## Cost Analysis and Margins

### Basic Tier (49 SAR ~ $13 USD/mo)

| Scenario | Documents | Chats | Credits Used | API Cost | Margin |
|----------|-----------|-------|-------------|----------|--------|
| Light user | 10 | 20 | 50 | ~$0.90 | ~$12 |
| Average user | 30 | 60 | 150 | ~$2.70 | ~$10 |
| Heavy user | 80 | 60 | 300 | ~$5.80 | ~$7 |
| Max extraction | 100 | 0 | 300 | ~$7.00 | ~$6 |

### Family Tier (99 SAR ~ $26 USD/mo)

| Scenario | Documents | Chats | Credits Used | API Cost | Margin |
|----------|-----------|-------|-------------|----------|--------|
| Light family | 30 | 100 | 190 | ~$3.40 | ~$23 |
| Average family | 100 | 200 | 500 | ~$9.00 | ~$17 |
| Heavy family | 250 | 250 | 1000 | ~$19.50 | ~$7 |
| Max extraction | 333 | 0 | 1000 | ~$23.00 | ~$3 |

### Free Tier (0 SAR)

| Scenario | Documents | Chats | Credits Used | API Cost |
|----------|-----------|-------|-------------|----------|
| Typical trial | 4 | 8 | 20 | ~$0.36 |
| All extraction | 6 | 0 | 18 | ~$0.48 |

Free tier cost is capped at ~$0.50/mo. Acceptable for user acquisition.

## API Cost Assumptions

These estimates assume mid-range usage per call:

| Component | Model | Cost per Call |
|-----------|-------|---------------|
| GLM-OCR | Self-hosted [zai-org/GLM-OCR](https://huggingface.co/zai-org/GLM-OCR) 0.9B (NVIDIA 3060) | ~$0.002/page |
| LLM extraction | GLM-4-plus | ~$0.03/doc |
| LLM extraction | GPT-4o | ~$0.05/doc |
| LLM normalization | GLM-4-plus (fallback only) | ~$0.005/call |
| Embedding | text-embedding-3-small | ~$0.0004/doc |
| Chat LLM | GLM-4-plus | ~$0.015/message |
| Chat LLM | GPT-4o | ~$0.025/message |

GLM is the default/cheapest provider. Using OpenAI or Kimi increases costs
but stays within margin at normal usage levels.

Self-hosted GLM-OCR cost is amortized GPU cost:
- NVIDIA 3060: ~$350, 3-year lifespan = ~$10/mo depreciation
- Electricity: ~$5/mo at moderate usage
- At 1000 pages/mo = ~$0.015/page. At 5000 pages/mo = ~$0.003/page.

## Implementation Details

### Where Credits Are Deducted

| Operation | Where | Code Path |
|-----------|-------|-----------|
| Extraction | Python worker (after results saved to DB) | `pipeline.py` -> `db.save_extraction_results()` -> `db.deduct_credits()` |
| Chat | Python API (after LLM responds) | `chat_service.py` -> `db.deduct_credits()` |
| Terminology | Never deducted | Free operation |

Credits are deducted AFTER results are successfully saved to the database, never before.
If a pipeline fails before save, no credits are charged.
If results are saved but credit deduction fails (e.g. race condition, RPC error), the user keeps their results and a warning is logged -- credit deduction is treated as non-fatal to avoid discarding completed work over a billing issue.

### Database

- `ai_credits` table: `credits_remaining`, `credits_monthly_allocation`, `period_start`, `period_end`
- `ai_credit_transactions` table: logs every deduction with `operation`, `credits_used`, `reference_type`, `reference_id`
- `deduct_ai_credits(user_uuid, credits_amount, operation_type, ref_type, ref_id)` RPC: atomic deduction with row locking

### Operation Types

Defined in `packages/types/src/subscription.ts`:

```typescript
export const AI_OPERATIONS = ['ocr', 'chat', 'summary', 'analysis', 'translation'] as const;
```

Currently active: `ocr` (extraction) and `chat`. Others reserved for future features.

### Credit Constants

Defined in `apps/web/lib/constants/ai.ts`:

```typescript
export const AI_CREDITS_PER_EXTRACTION = 3;
export const AI_CREDITS_PER_CHAT = 1;
```

Also mirrored in `services/ai/.env`:

```
AI_CREDITS_PER_EXTRACTION=3
AI_CREDITS_PER_CHAT=1
```

### Tier Allocations

Source of truth: `supabase/schemas/core/03_functions_and_triggers.sql` in `get_tier_limits()`:

```sql
CASE tier_name
    WHEN 'free' THEN 20
    WHEN 'basic' THEN 300
    WHEN 'family' THEN 1000
END
```

## Future Considerations

- **Per-page pricing**: Multi-page documents could cost more (e.g., 3 credits for 1-5 pages, 5 credits for 6-20 pages). Not implemented yet -- current flat rate is simpler.
- **Provider surcharge**: If a user explicitly picks GPT-4o over GLM, could charge 1 extra credit. Not implemented -- keep it simple for now.
- **Credit packs**: One-time credit purchases outside subscription. Polar supports this but not yet built.
- **Usage alerts**: Notify users at 80% and 100% credit usage. Frontend notification system exists.
