# AI Pipeline v3 — Comprehensive Analysis

> Updated 2026-03-07. Based on full source code review of all layers, prompts, models, and database schema.
> Previous version: 2026-03-06. Updated to reflect targeted vision restructuring and Prefect orchestration.
>
> **Orchestration**: Each pipeline layer is a Prefect `@task` with retries and timeouts. The full pipeline is a Prefect `@flow`. See `app/pipeline/orchestrator.py`. Dashboard at `:4200`.

---

## Table of Contents

1. [Pipeline Overview](#1-pipeline-overview)
2. [Layer 0: Prefill (Pre-Upload)](#2-layer-0-prefill-pre-upload)
3. [Layer 1: Document Download](#3-layer-1-document-download)
4. [Layer 2: Dual OCR](#4-layer-2-dual-ocr)
5. [Layer 2.5: Preprocessing](#5-layer-25-preprocessing)
6. [Layer 3: Extraction (Stage A + B)](#6-layer-3-extraction-stage-a--b)
7. [Layer 4b: Targeted Vision](#7-layer-4b-targeted-vision)
8. [Layer 4: Canonical Mapping](#8-layer-4-canonical-mapping)
9. [Layer 5: Normalization + Abnormality](#9-layer-5-normalization--abnormality)
10. [Layer 6: Persistence + Embedding](#10-layer-6-persistence--embedding)
11. [Data Flow Diagram](#11-data-flow-diagram)
12. [Canonical Concepts & Self-Learning](#12-canonical-concepts--self-learning)
13. [Known Issues](#13-known-issues)
14. [Recommendations](#14-recommendations)
15. [Changelog](#15-changelog)

---

## 1. Pipeline Overview

The pipeline processes a medical document through 7 layers (including 4b), transforming a raw file into structured, normalized, searchable health records.

```
Document Upload
       |
       v
+---------------------------------------------------------+
|  Layer 0: PREFILL (separate endpoint, pre-upload)       |
|  Model: gemini-flash-lite (via LiteLLM)                 |
|  Purpose: Suggest title, date, hospital, doctor         |
+---------------------------------------------------------+
       |
       v  (User confirms upload)
       |
+---------------------------------------------------------+
|  Layer 1: DOWNLOAD                                      |
|  Downloads file from Supabase Storage                   |
+---------------------------------------------------------+
       |
       v
+---------------------------------------------------------+
|  Layer 2: DUAL OCR                                      |
|  PaddleOCR (bboxes) + GLM-OCR (semantic text), merge    |
|  Output: MergedOCRResult (text + paddle_pages)          |
+---------------------------------------------------------+
       |
       v
+---------------------------------------------------------+
|  Layer 2.5: PREPROCESSING (regex)                       |
|  Pure regex: date, type, hospital, doctor, language      |
|  No LLM call -- fast metadata extraction fallback       |
+---------------------------------------------------------+
       |
       v
+---------------------------------------------------------+
|  Layer 3: EXTRACTION (two-stage)                        |
|  Stage A: LangExtract (few-shot + char offsets -> bbox) |
|  Stage B: Instructor (structured extraction + metadata) |
|  Merge: A entities + B metadata + B gap-fill            |
|  Dedup: by test_name/med_name/vital_type/diag_name      |
+---------------------------------------------------------+
       |
       v
+---------------------------------------------------------+
|  Layer 4b: TARGETED VISION (after canonical)            |
|  Model: gemini-flash (vision, via LiteLLM)              |
|  Only runs for Tier 3 (LLM) or unmapped labs            |
|  Per-page rendering, targeted per-test prompts          |
|  Skipped entirely when all labs are Tier 1 (alias)      |
|  Re-runs canonical if test names corrected              |
|  Cost: $0 for most docs, ~$0.001/page for Tier 3       |
+---------------------------------------------------------+
       |
       v
+---------------------------------------------------------+
|  Layer 4: CANONICAL MAPPING                             |
|  Tier 1: Multi-term alias search (instant, GIN index)   |
|  Tier 2: Embedding similarity (fast, HNSW index)        |
|  Tier 3: LLM arbitration (slow)                         |
|  Tier 4: New concept creation (slow)                    |
|  + Confidence blending (match_confidence x extraction)  |
|  Output: canonical_name, canonical_unit, category       |
+---------------------------------------------------------+
       |
       v  Post-canonical dedup (NEW)
       |  Merges entities with same canonical_name + value
       |
+---------------------------------------------------------+
|  Layer 5: NORMALIZATION + ABNORMALITY                   |
|  Pass 1: Deterministic unit conversion                  |
|  Pass 1.1: Same-unit passthrough (NEW)                  |
|  Pass 1.5: Ratio->% heuristic                          |
|  Pass 2: LLM batch conversion fallback                  |
|  Pass 3: Plausibility + abnormal/critical detection     |
|  Output: normalized_value, canonical_unit, flags        |
+---------------------------------------------------------+
       |
       v
+---------------------------------------------------------+
|  Layer 6: PERSISTENCE + EMBEDDING                       |
|  save_extraction_results() RPC (atomic upsert)          |
|  Cross-document dedup by canonical_name (DB index)      |
|  Chunk text -> embed -> document_embeddings (RAG)       |
|  Deduct AI credits, send notification                   |
+---------------------------------------------------------+
```

### Entry Points

| Endpoint | What it calls | When |
|---|---|---|
| `POST /documents/prefill` | Layer 0 only | User uploads a file, before saving |
| `POST /documents/{id}/process` | Layers 1-6 | User clicks "Analyze" or auto-trigger |
| `POST /documents/{id}/rerun/{layer}` | Single layer | Sandbox debug: rerun one layer |

### Models Used (all via LiteLLM proxy at :4000)

| Layer | Model Alias | Purpose |
|---|---|---|
| 0 (Prefill) | `gemini-flash-lite` | Metadata suggestions |
| 2 (OCR) | `glm-ocr-local` / `glm-ocr-cloud` | Text extraction from image |
| 3A (LangExtract) | `gemini-flash` | Entity extraction + offsets |
| 3B (Instructor) | `gemini-flash` | Structured extraction + metadata |
| 3b (Vision) | `gemini-flash` (vision) | Image-based verification + extraction |
| 4 (Canonical) | `gemini-embedding` | Embedding for vector search |
| 4 (Canonical) | `gemini-flash` | Arbitration + new concept creation |
| 5 (Normalization) | `gemini-flash` | Batch unit conversion fallback |

---

## 2. Layer 0: Prefill (Pre-Upload)

**File:** `app/pipeline/prefill.py`
**Endpoint:** `POST /documents/prefill`
**When:** User picks a file to upload, BEFORE the document is saved to DB.

### What It Does

1. Runs **PaddleOCR mobile** (fast det model) on the file to get raw text
2. Calls `preprocess_quick()`:
   - Cleans text (NFKC normalization, whitespace collapse)
   - Sends first 3000 chars to **Gemini Flash Lite** with `PREFILL_SYSTEM_PROMPT`
   - Timeout: 3 seconds (hard cutoff)
3. Returns suggestions to the frontend: `title`, `date`, `hospital`, `doctor`, `tags`, `type`

### The Prompt

```
You are a medical document metadata extractor. Given document text, output a single JSON object.

{"title":"...","date":"YYYY-MM-DD or null","hospital":"...","doctor":"...","tags":[...],"type":"Lab Report"}
```

### Example Flow

```
Input:  Scanned lab report image
        |
PaddleOCR mobile: "LABORATORY REPORT\nKing Fahad Hospital\nDate: 2024-01-15\n..."
        |
Gemini Flash Lite: {"title": "Complete Blood Count", "date": "2024-01-15",
                    "hospital": "King Fahad Hospital", "doctor": "Dr. Ahmed", ...}
        |
Frontend: Pre-fills the upload form fields
```

---

## 3. Layer 1: Document Download

**File:** `app/pipeline/runner.py` (lines ~105-130)

Simple step: downloads the file bytes from Supabase Storage using the document's `file_path`. No LLM involved.

```python
file_bytes = await db.download_file(bucket, doc["file_path"])
```

---

## 4. Layer 2: Dual OCR

**File:** `app/pipeline/layers/ocr.py` (492 lines)
**Config:** `OCR_ENGINE=dual` (default)

### What It Does

Runs two OCR engines in parallel and merges results:

```
+----------------+     +----------------+
|  PaddleOCR     |     |   GLM-OCR      |
|  PP-OCRv5      |     |  (Ollama or    |
|  server det    |     |  Zhipu cloud)  |
|                |     |                |
|  Output:       |     |  Output:       |
|  - Bboxes      |     |  - Markdown    |
|  - Per-box     |     |    text        |
|    text        |     |  - Better      |
|  - Polygons    |     |    quality     |
|  - Page dims   |     |                |
+--------+-------+     +--------+-------+
         |                      |
         +----------+-----------+
                    v
            MergedOCRResult {
              text: GLM text (preferred for extraction)
              paddle_pages: PaddleOCR boxes (for grounding)
              glm_text: GLM markdown
              method: "merged"
            }
```

### Why Two Engines?

| Engine | Strength | Weakness |
|---|---|---|
| **PaddleOCR** | Precise bounding boxes per word/phrase, fast, local | Text quality lower, misreads units |
| **GLM-OCR** | Better text quality, understands tables, markdown output | No bounding boxes, slower |

**Merge strategy:** Use GLM text for LLM extraction (higher quality), PaddleOCR boxes for visual grounding (bbox highlighting in the document viewer).

### Fallback Chain

```
1. Try GLM-OCR -> if fails:
2. Try Gemini Vision OCR -> if fails:
3. PaddleOCR text only (paddle_pages still available)
```

### PDF Handling

PDFs are converted page-by-page to PNG at 150 DPI via PyMuPDF (`fitz`). Each page is OCR'd separately, then results are concatenated with page separators.

---

## 5. Layer 2.5: Preprocessing

**File:** `app/pipeline/prefill.py` -> `preprocess_full()`
**When:** Called in the main pipeline after OCR, before extraction.

### What It Does

**Pure regex -- no LLM call.** Extracts metadata as a fallback/supplement:

| Field | How |
|---|---|
| `suggested_date` | Regex patterns for dates (YYYY-MM-DD, DD/MM/YYYY, etc.) |
| `suggested_type` | Keyword patterns: "lab report", "prescription", "discharge", etc. |
| `suggested_hospital` | Regex after "Hospital:", "Medical Center", etc. |
| `suggested_doctor` | Regex after "Dr.", "Doctor:", "Physician:" |
| `language` | Arabic vs Latin character ratio |

### Why It Exists

The pipeline uses these values as **fallback** if Layer 3 (LLM extraction) fails to extract metadata. In `runner.py`:

```python
# After Layer 3:
if not result.metadata.document_date and preprocess.suggested_date:
    result.metadata.document_date = preprocess.suggested_date
```

---

## 6. Layer 3: Extraction (Stage A + B)

**File:** `app/pipeline/layers/extraction.py` (orchestrator, 173 lines)
**Files:** `extraction_langextract.py` (Stage A, 298 lines), `extraction_instructor.py` (Stage B, 188 lines)
**Models:** Both use `gemini-flash`

### Architecture

Both stages call the **same Gemini API** with **different prompts**:

```
            +---------------------------------+
            |       gemini-flash              |
            |     (via LiteLLM proxy)         |
            +-----------+---------+-----------+
                        |         |
              +---------+--+  +---+----------+
              |  Stage A   |  |   Stage B     |
              | LangExtract|  |  Instructor   |
              |            |  |               |
              | Few-shot   |  | Zero-shot     |
              | + char     |  | + metadata    |
              |   offsets  |  |   extraction  |
              | -> bboxes  |  |               |
              +-----+------+  +---+-----------+
                    |             |
                    +------+------+
                           v
                    Merge + Dedup
```

### Stage A: LangExtract

**Purpose:** Extract entities WITH character offsets for bounding box grounding.

**Prompt:** `LANGEXTRACT_SYSTEM_PROMPT` + 3 few-shot examples (lab report, prescription, flagged labs).

**Output per entity:**
```json
{
  "entity_type": "lab_result",
  "name": "Hemoglobin",
  "value": 14.2,
  "raw_value_text": "14.2",
  "unit": "g/dL",
  "reference_min": 12.0,
  "reference_max": 17.5,
  "is_abnormal": false,
  "source_text": "Hemoglobin     14.2      g/dL      12.0 - 17.5",
  "char_start": 150,
  "char_end": 198,
  "confidence": 0.95,
  "notes": null,
  "ai_notes": null
}
```

**After LLM response, grounding happens:**

1. `build_char_offset_map()` -- builds a lookup from PaddleOCR boxes: `[(char_start, char_end, bbox, text), ...]`
2. For each entity, `_build_source()`:
   - Searches for `entity_name` in PaddleOCR's concatenated text (NOT GLM text)
   - If multiple matches: uses `entity_value` to disambiguate (finds the row containing that number within 2% vertical distance)
   - Falls back to fragment-based matching if exact substring not found
   - Result: `ExtractionSourceEntity` with `bounding_box: {x1, y1, x2, y2, page_height, page_number}`
3. Also saves `paddle_row_text` -- all PaddleOCR text on the same visual row (used later in normalization as unit fallback)

**Retry:** Up to 2 attempts. If both fail or return 0 entities, Stage B is the full fallback.

### Stage B: Instructor

**Purpose:** Structured extraction + document metadata. Always runs (even if Stage A succeeds).

**Prompt:** `EXTRACTION_SYSTEM_PROMPT` (longer, more detailed, zero-shot).

**Output:**
```json
{
  "lab_results": [...],
  "medications": [...],
  "vital_signs": [...],
  "diagnoses": [...],
  "metadata": {
    "title": "Complete Blood Count",
    "document_date": "2024-01-15",
    "hospital_name": "City Medical Center",
    "doctor_name": "Dr. Ahmed",
    "document_type": "Lab Report",
    "ai_notes": null
  }
}
```

**No grounding** -- no char offsets, no bboxes.

### Merge Strategy

```
If Stage A succeeded AND Stage B succeeded:
  -> entities = Stage A (have bboxes)
  -> metadata = Stage B (richer metadata extraction)
  -> gap-fill: for each Stage B entity not in Stage A (by name), append it

If Stage A failed AND Stage B succeeded:
  -> Use Stage B entirely (lose bounding boxes)

If both failed:
  -> Empty result, pipeline continues but saves nothing useful
```

### Deduplication

After merge, removes exact duplicates within each list:
- Labs: by `test_name.lower()`
- Meds: by `name.lower()`
- Vitals: by `vital_type.lower()`
- Diagnoses: by `name.lower()`

---

## 7. Layer 4b: Targeted Vision

**File:** `app/pipeline/layers/targeted_vision.py`
**When:** After Layer 4 (canonical mapping + dedup), before Layer 5 (normalization). Only runs when Tier 3/unmapped labs exist.
**Cost:** $0 for most documents (skipped when all labs are Tier 1 alias-mapped). ~$0.001/page when triggered.
**Added:** 2026-03-07 (replaced Layer 3b whole-file vision verification)

### What It Does

Targeted per-page vision verification for labs that failed to map via alias or embedding (Tier 3 LLM-mapped or unmapped). Runs **after** canonical mapping so it can gate on mapping quality.

1. **Filter**: Find labs where `mapping_method in ("llm", None)` or `needs_review and not canonical_name`
2. **Skip**: If no qualifying labs → return immediately (zero cost, zero latency)
3. **Group by page**: Look up page numbers from `extraction_sources` by `entity_index`
4. **Render**: Convert PDF pages to PNG at 200 DPI (cached per page), or use raw image bytes
5. **Verify**: For each target lab, send page image + targeted prompt asking Gemini to find that specific test
6. **Correct**: Apply value/unit/ref_range/test_name corrections when confidence >= 0.7
7. **Re-map**: If any test names changed (confidence >= 0.8), re-run canonical mapping

### Key Differences from Old Vision Verify (Layer 3b)

| Aspect | Old (3b) | New (4b) |
|--------|----------|----------|
| When | Before canonical | After canonical |
| Scope | ALL labs, ALL pages | Only Tier 3/unmapped, specific pages |
| Prompt | Generic "extract everything" | Targeted "find test X on this page" |
| Cost | ~$0.003/doc always | $0 for 97% of docs |
| Time | ~10.5s/doc | 0s for most, 2-5s when triggered |
| Accuracy | Low (generic extraction) | High (targeted verification) |

### Deep Analyze (On-Demand)

**Endpoint:** `POST /documents/deep-analyze`
**When:** User clicks "Deep Analyze" button on completed document
**Scope:** ALL lab results (not just Tier 3), full document vision verification
**Returns:** `LabResultSuggestion[]` fed into existing batch review UI

This replaces the old automatic whole-file vision with an opt-in manual action. Users can trigger it when they want full verification of all results.

---

## 8. Layer 4: Canonical Mapping

**File:** `app/pipeline/layers/canonical.py` (~620 lines)
**Models:** `gemini-embedding` (embeddings), `gemini-flash` (arbitration/creation)
**Database:** `canonical_concepts` table (129 seed concepts + per-user LLM-created)

### What It Does

Maps raw extracted names (e.g., "WHITEBLOODCELL (WBC) COUNT") to standardized canonical concepts (e.g., "White Blood Cell Count") with canonical_unit, LOINC code, category, and metadata.

### Four-Tier Matching

```
Raw Name: "HEMOGLOBIN (HGB)"
                |
    +-----------+--------------+
    |  Tier 1: Alias Search    |  <- Instant (DB GIN index lookup)
    |                          |
    |  Search terms:           |
    |  1. "hemoglobin (hgb)"   |
    |  2. "hgb"                |
    |  3. "hemoglobin"         |
    |                          |
    |  Check each against      |
    |  canonical_concepts      |
    |  aliases[] column        |
    |  + dimension guard       |
    |                          |
    |  Match: "hemoglobin"     |
    |  -> Hemoglobin (g/dL)    |
    |  match_confidence: 0.98  |
    +--------------------------+

Raw Name: "TRANSFERRIN SAT."
                |
    +-----------+--------------+
    |  Tier 1: Alias Search    |
    |  No match found          |
    +-----------+--------------+
                |
    +-----------+--------------+
    |  Tier 2: Embedding       |  <- Fast (HNSW vector search)
    |                          |
    |  Embed "TRANSFERRIN SAT."|
    |  -> 768-dim vector       |
    |                          |
    |  Vector search against   |
    |  canonical_concepts      |
    |  embedding column        |
    |                          |
    |  Best match:             |
    |  "Transferrin Saturation" |
    |  (similarity=0.92)       |
    |                          |
    |  0.92 >= 0.85 ->         |
    |  Auto-accept             |
    |  match_confidence: 0.92  |
    |  + adds alias for next   |
    +--------------------------+

Raw Name: "SGPT"
                |
    +-----------+--------------+
    |  Tier 2: Embedding       |
    |  Best: "ALT" (sim=0.72)  |
    |  0.65 <= 0.72 < 0.85     |
    +-----------+--------------+
                |
    +-----------+--------------+
    |  Tier 3: LLM Arbitrate   |  <- Slow (LLM call)
    |                          |
    |  "Is 'SGPT' the same     |
    |   as 'ALT'?"             |
    |                          |
    |  LLM: {"match": "ALT",   |
    |   "confidence": 0.95}    |
    |                          |
    |  Accept, add alias       |
    |  match_confidence: 0.95  |
    +--------------------------+

Raw Name: "CD4+HELPER"
                |
    +-----------+--------------+
    |  Tiers 1-3: No match     |
    +-----------+--------------+
                |
    +-----------+--------------+
    |  Tier 4: Create New      |  <- Slow (LLM + embed + insert)
    |                          |
    |  LLM: "Standardize       |
    |  'CD4+HELPER'"           |
    |                          |
    |  -> {"canonical_name":   |
    |     "CD4+ T cell count", |
    |     "code": null,        |
    |     "category":          |
    |      "immunology"}       |
    |                          |
    |  Embed + insert into     |
    |  canonical_concepts      |
    |  (user_id = user's ID)   |
    |  match_confidence: 0.60  |
    +--------------------------+
```

### Confidence System (Updated 2026-03-06)

Each tier assigns a `match_confidence` that gets blended with the extraction confidence:

| Tier | Match Type | match_confidence |
|---|---|---|
| 1 | Alias full-name match | 0.98 |
| 1 | Alias sub-term match | 0.90 |
| 2 | Embedding auto-accept (>= 0.85) | actual similarity score |
| 3 | LLM arbitration | LLM's returned confidence |
| 4 | New concept (reused existing) | 0.80 |
| 4 | New concept (truly new) | 0.60 |
| - | Unmapped | 0.30 |

Final confidence: `min(extraction_confidence, match_confidence)`. This ensures that a low-confidence extraction + high-confidence alias still flags for review.

### Dimension Guard

Prevents mixing percentage and absolute lab tests:

```
Entity: "LYMPH" with unit "CU.MM" (count_per_vol)

Alias search finds:
  1. "Lymphocytes (%)"  -> canonical_unit = "%" -> classify = "percent"
     Entity unit CU.MM  -> classify = "count_per_vol"
     percent != count_per_vol -> SKIP

  2. "Lymphocytes, absolute" -> canonical_unit = "x10^9/L" -> classify = "count_per_vol"
     Entity unit CU.MM -> classify = "count_per_vol"
     count_per_vol = count_per_vol -> MATCH
```

### Self-Learning

When a match is found via embedding or sub-term, the original full name is added as a new alias to the concept. Next time, Tier 1 catches it instantly:

```
Document 1: "Hemoglobine" (never seen before)
  -> Tier 1 (alias): miss
  -> Tier 2 (embedding): hit! similarity=0.92 to "Hemoglobin"
  -> Adds "hemoglobine" as alias to Hemoglobin row

Document 2: "Hemoglobine" (seen before)
  -> Tier 1 (alias): HIT! instant match, no embedding needed
```

### Post-Canonical Dedup (Added 2026-03-06)

After canonical mapping, `_dedup_by_canonical()` merges entities that mapped to the same concept:

```python
# Key: (canonical_name.lower(), value, normalized_unit)
# Keep: highest extraction_confidence, tie-break by grounding
# Merge: ref ranges from duplicates into the winner
```

This solves the Stage A/B duplication problem where "CHOLESTROL, TOTAL" (Stage A) and "Total Cholesterol" (Stage B) both map to canonical "Total Cholesterol".

### What Gets Set on Each Entity

```python
lab.canonical_name = "White Blood Cell Count"
lab.canonical_unit = "x10^9/L"              # from seed concept
lab.mapping_method = "alias"                 # or "embedding", "llm", "unmapped"
lab.category = "hematology"
lab.test_code = "6690-2"                     # LOINC
lab.concept_metadata = {"unit_conversions": {"thou/ul": 1.0, ...}, "normal_ranges": {...}}
lab.concept_id = "uuid-of-concept"
lab.needs_review = False                     # True for LLM-created concepts
lab.extraction_confidence = min(original, match_confidence)  # blended
```

---

## 9. Layer 5: Normalization + Abnormality

**File:** `app/pipeline/layers/normalization.py` (~300 lines)
**File:** `app/utils/unit_converter.py` (~650 lines)
**Model:** `gemini-flash` (batch conversion fallback only)

### What It Does

Converts raw values/units to canonical units and detects abnormal/critical values.

### Pass 1: Deterministic Conversion

```
Input:  value=5.1, unit="THOUS./CU.MM", canonical_unit="x10^9/L"
                |
                v
        normalize_unit_str("THOUS./CU.MM")
        -> "thou/ul"  (via _SHORTHAND_MAP: cu.mm->/ul, thous.->thou)
                |
                v
        normalize_unit_str("x10^9/L")
        -> "x10^9/l"
                |
                v
        convert_value(5.1, "THOUS./CU.MM", "White Blood Cell Count",
                      db_conversions={"thou/ul": 1.0}, target_unit="x10^9/L")
                |
        Priority chain:
        1. Exact match in db_conversions? "thou/ul" -> factor=1.0
                |
                v
        normalized_value = 5.1 * 1.0 = 5.1
        canonical_unit = "x10^9/L"
        reference_min = 4 * 1.0 = 4
        reference_max = 11 * 1.0 = 11
        original_reference_min = 4   (saved before conversion)
        original_reference_max = 11
```

**Conversion priority chain in `convert_value()`:**

```
1. Normalize both units -> if identical after normalization -> factor = 1.0
2. Check unit equivalence groups (13 groups of chemically identical units)
   e.g., meq/l = mmol/l for monovalent electrolytes
3. Check DB conversions (from concept_metadata.unit_conversions)
4. Check static CANONICAL_UNITS dict (~75 entries)
5. Special cases: Fahrenheit->Celsius, HbA1c IFCC->NGSP
6. If all fail -> return (None, None)
```

### PaddleOCR Unit Fallback

When the GLM-extracted unit fails conversion, try extracting a unit from the PaddleOCR row text:

```
GLM extracted:  unit = "UNITS/" (truncated)
PaddleOCR row:  "AMYLASE,SERUM 33 IU/L 0-100"
                                ^^^^
Extracted unit: "IU/L"
Retry conversion with "IU/L" -> succeeds
```

### Pass 1.1: Same-Unit Passthrough (Added 2026-03-06)

Ensures `normalized_value` is set even when no conversion is needed (units already match):

```python
# If unit and canonical_unit normalize to the same string, or are equivalent:
if from_norm == to_norm or units_equivalent(from_norm, to_norm):
    lab.normalized_value = lab.value  # passthrough, factor = 1.0
```

This fixes the UI showing "--" for ref ranges when units matched but `normalized_value` was never set.

### Pass 1.5: Ratio->% Heuristic

```
Hematocrit: value=0.5, canonical_unit="%"
0 < 0.5 < 1 and canonical_unit is "%" -> multiply by 100
normalized_value = 50%
needs_review = True (flagged for human verification)
```

### Pass 2: LLM Batch Conversion

All remaining unconverted (from_unit, to_unit) pairs are batched into one LLM call:

```
Prompt: "Convert these:
- Amylase: UNITS/ -> U/L
- MCHC: PERCENT -> pg"

LLM returns: [
  {"test": "Amylase", "from": "UNITS/", "to": "U/L", "factor": 1.0},
  {"test": "MCHC", "from": "PERCENT", "to": "pg", "factor": null}  <- impossible
]
```

Successful factors are cached in `canonical_concepts.metadata.unit_conversions` so future runs use deterministic conversion (Pass 1) instead of calling the LLM again.

### Pass 3: Plausibility + Abnormality

```
check_plausibility(value=651, test="CD4+ T cell absolute count",
                   ref_min=500, ref_max=1500)
  -> range_width = 1000
  -> bounds: [500 - 10*1000, 1500 + 10*1000] = [-9500, 11500]
  -> 651 is within bounds -> plausible

check_abnormal(value=651, ref_min=500, ref_max=1500)
  -> 500 <= 651 <= 1500 -> is_abnormal=False, is_critical=False
```

**Critical threshold:** value outside `2 x range_width` beyond bounds.

---

## 10. Layer 6: Persistence + Embedding

**File:** `app/pipeline/runner.py` -> `_build_extraction_data()` + `db.save_extraction_results()`
**Database function:** `save_extraction_results()` in `31_ai_functions.sql`

### Persistence

The `_build_extraction_data()` helper serializes the full `ExtractionResult` into a dict matching the RPC parameter schema:

```python
{
  "extracted_text": "full OCR text",
  "ai_summary": null,  # not used yet
  "ai_metadata": {"hospital_name": "...", "doctor_name": "...", ...},
  "lab_results": [
    {
      "test_name": "Hemoglobin",
      "value": 14.0,
      "unit": "GM/DL",
      "reference_min": 12.0,
      "reference_max": 16.0,
      "is_abnormal": false,
      "canonical_name": "Hemoglobin",
      "canonical_unit": "g/dL",
      "normalized_value": 14.0,
      "mapping_method": "alias",
      "category": "hematology",
      "original_reference_min": 12.0,
      "original_reference_max": 16.0,
      ...
    }, ...
  ],
  "medications": [...],
  "vital_signs": [...],
  "diagnoses": [...],
  "extraction_sources": [...]
}
```

The PostgreSQL `save_extraction_results()` function:
1. **Deletes** all existing extractions for the document (idempotent re-processing)
2. **Inserts** all entities into their respective tables
3. **Links** extraction sources to entity IDs via `entity_index` mapping
4. **Updates** the document row with `extracted_text` and `ai_metadata`

### Cross-Document Dedup (Updated 2026-03-06)

The DB unique index now uses canonical_name for dedup:

```sql
CREATE UNIQUE INDEX idx_lab_results_dedup
  ON public.lab_results (
    profile_id,
    lower(trim(COALESCE(canonical_name, test_name))),
    COALESCE(test_date, '1900-01-01'::date),
    value,
    lower(trim(COALESCE(canonical_unit, unit)))
  );
```

This means re-uploading the same lab report with different OCR names will be caught as a duplicate if both map to the same canonical concept.

### Embedding (RAG)

After saving, the pipeline:
1. Chunks the OCR text (by sentences/paragraphs)
2. Embeds each chunk with `gemini-embedding` (768 dimensions)
3. Inserts into `document_embeddings` table with metadata (document_title, page, date)

These embeddings power the AI chat assistant's RAG retrieval.

---

## 11. Data Flow Diagram

### What Each Layer Reads and Writes

```
Layer  | Reads                        | Writes / Modifies
-------+------------------------------+--------------------------------------
  0    | File bytes (from upload)     | Returns JSON to frontend (not saved)
  1    | document.file_path           | file_bytes (in memory)
  2    | file_bytes                   | MergedOCRResult (in memory)
 2.5   | OCR text                     | PreprocessResult (in memory)
  3    | OCR text + paddle_pages      | ExtractionResult with entities + sources
 3b    | file_bytes + ExtractionResult| Updated ExtractionResult (reconciled)
       |                              | VisionVerification metadata
  4    | ExtractionResult             | Sets canonical_name, canonical_unit, etc.
       | canonical_concepts table     | May INSERT new concepts, ADD aliases
       |                              | Post-canonical dedup (merges duplicates)
  5    | ExtractionResult             | Sets normalized_value, is_abnormal, etc.
       | canonical_concepts metadata  | May UPDATE concept metadata (cache factors)
  6    | ExtractionResult             | lab_results, vital_signs, medications,
       |                              | diagnoses, extraction_sources,
       |                              | document_embeddings tables
       |                              | documents.extracted_text, ai_metadata
       |                              | Deducts AI credits
```

### Entity Lifecycle

```
             Layer 3              Layer 4              Layer 4b             Layer 5            Layer 6
            ---------            ---------            ---------            ---------          ---------
test_name -----> "HEMOGLOBIN (HGB)"
value ---------> 14.0
unit ----------> "GM/DL"
ref_min -------> 12.0
ref_max -------> 16.0
is_abnormal ---> false
source_text ---> "HEMOGLOBIN (HGB)  14..."
confidence ----> 0.95
                                  ai_notes ----------> null (Tier 1, no vision needed)
                                                  canonical_name -------> "Hemoglobin"
                                                  canonical_unit -------> "g/dL"
                                                  mapping_method -------> "alias"
                                                  category -------------> "hematology"
                                                  test_code ------------> "718-7"
                                                  concept_id -----------> uuid
                                                  confidence -----------> min(0.95, 0.98) = 0.95
                                                                        normalized_value ----> 14.0
                                                                        canonical_unit ------> "g/dL"
                                                                        reference_min -------> 12.0
                                                                        reference_max -------> 16.0
                                                                        orig_ref_min --------> 12.0
                                                                        orig_ref_max --------> 16.0
                                                                        is_abnormal ---------> false
                                                                        is_critical ---------> false
                                                                                                -> INSERT INTO
                                                                                                   lab_results
                                                                                                -> INSERT INTO
                                                                                                   extraction_sources
```

---

## 12. Canonical Concepts & Self-Learning

### Database Schema

```sql
CREATE TABLE public.canonical_concepts (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    user_id uuid,                          -- NULL = global (seed), non-NULL = per-user
    concept_type text NOT NULL,            -- 'lab_test', 'medication', 'diagnosis', 'vital_sign'
    canonical_name text NOT NULL,
    canonical_code text,                   -- LOINC code
    code_system text,                      -- 'LOINC'
    aliases text[] DEFAULT '{}',           -- searchable via GIN index
    category text,                         -- 'hematology', 'chemistry', etc.
    canonical_unit text,                   -- target unit for normalization
    embedding extensions.vector(768),      -- searchable via HNSW index
    metadata jsonb DEFAULT '{}',           -- unit_conversions, normal_ranges
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);
```

### Current Seed

129 concepts loaded from `app/seed/canonical_seed.json` with `python3 -m app.seed.load_seed --reset`. Each concept has:
- LOINC code (`canonical_code`)
- **LOINC-enriched aliases** (~15-33 per lab concept, up from ~5-15) including:
  - English synonyms from LOINC RELATEDNAMES2 (noise-filtered)
  - SHORTNAME and CONSUMER_NAME
  - 7 language translations (French, Spanish, German, Turkish, Chinese, Russian, Arabic)
  - Original custom aliases preserved first (OCR garbles, formatting variants)
- Unit conversion factors (`metadata.unit_conversions`)
- Normal ranges by sex (`metadata.normal_ranges`)
- Pre-computed embedding (768-dim, generated at load time)

### Self-Learning Flow

The 4-tier system creates a feedback loop where every processed document enriches the alias database:

```
Tier 1 (alias):    Exact match -> instant
                   Sub-term match -> adds full name as alias for next time
Tier 2 (embed):    Auto-accept (>= 0.85) -> adds as alias for next time
                   Low confidence -> asks LLM (Tier 3)
Tier 3 (LLM):     Confirmed match -> adds as alias for next time
                   No match -> creates new concept (Tier 4)
Tier 4 (create):   LLM standardizes name -> checks if concept already exists
                   If exists: adds raw name as alias
                   If truly new: inserts new row with embedding
```

Every successful match or creation adds an alias. Over time, more names hit Tier 1 (instant) instead of requiring expensive embedding searches or LLM calls.

### LOINC Seed Enrichment (Done 2026-03-06)

The seed was enriched from LOINC 2.82 official data using `app/seed/build_seed_from_loinc.py`.

**Results:** 86 lab concepts enriched, aliases expanded from 599 to 1,874 (+1,275). Arabic coverage: 92 concepts (up from ~30 manual).

**Data sources used (from `Loinc_2.82.zip`, extracted to `data/loinc/` — gitignored):**

| Source | Coverage (of 80 LOINC codes) | What it adds |
|---|---|---|
| `Loinc.csv` RELATEDNAMES2 | 80/80 | English synonyms (noise-filtered: terms in ≥5 concepts removed) |
| `Loinc.csv` SHORTNAME | 80/80 | Lab abbreviation (e.g., "Hgb Bld-mCnc") |
| `ConsumerName.csv` | 80/80 | Patient-friendly name (e.g., "Hemoglobin, Blood") |
| French (`frFR18`) | 80/80 | French COMPONENT + LONG_COMMON_NAME |
| Spanish (`esES12`) | 80/80 | Spanish COMPONENT + LONG_COMMON_NAME |
| Chinese (`zhCN5`) | 80/80 | Chinese COMPONENT |
| German (`deDE15`) | 77/80 | German COMPONENT + LONG_COMMON_NAME |
| Turkish (`trTR19`) | 70/80 | Turkish COMPONENT |
| Russian (`ruRU20`) | 70/80 | Russian COMPONENT |
| Arabic (`arJO32`) | 24/80 | Arabic RELATEDNAMES2 (full translated names) |

**Noise filtering:** Dynamic blocklist (any RELATEDNAMES2 term appearing in ≥5 of our 80 concepts) + static blocklist (76 generic terms like "chemistry", "quantitative", "serum", "blood", "random", etc.).

**What LOINC does NOT provide:**
- OCR garbles ("cholestrol", "hemogloben") -- Halaty-specific, kept as custom aliases
- Lab-specific formatting ("CHOLESTEROL, TOTAL") -- kept as custom aliases
- Handwriting artifacts -- handled by Tier 2 (embedding) and Tier 3 (LLM)

**Re-running enrichment:** `cd services/ai-v3 && .venv/bin/python -m app.seed.build_seed_from_loinc` (requires `data/loinc/` CSVs extracted from `Loinc_2.82.zip`).

**Impact:** More Tier 1 hits (instant, free), fewer Tier 2-4 calls (expensive). Better worldwide coverage from official translations.

---

## 13. Known Issues

### Issue 1: Prefill Hallucinations

| Aspect | Detail |
|---|---|
| **Where** | Layer 0 (prefill), `preprocess_quick()` |
| **Model** | `gemini-flash-lite` |
| **Symptom** | Doctor name, hospital name invented when not in document |
| **Root cause** | Model too aggressive at completing; prompt lacks strong anti-hallucination constraint; no verification against OCR text |
| **Impact** | User sees wrong metadata pre-filled in upload form |
| **Severity** | Medium -- user can correct, but erodes trust |

### Issue 2: LLM-Created Concepts Missing `canonical_unit`

| Aspect | Detail |
|---|---|
| **Where** | Layer 4, `_create_new_concept()` |
| **Symptom** | New concepts always have `canonical_unit: null` |
| **Root cause** | `MAPPING_NEW_CONCEPT_PROMPT` doesn't ask for canonical_unit; `_create_new_concept()` hardcodes `"canonical_unit": None` in the return dict |
| **Impact** | All tests matching LLM-created concepts can never be normalized |
| **Severity** | High -- cascading failure into Layer 5 |

### Issue 3: Stage A/B Are Not True Redundancy

| Aspect | Detail |
|---|---|
| **Where** | Layer 3 |
| **Symptom** | Misleading architecture -- appears to be A->B fallback, but both call same API |
| **Root cause** | Both stages use `provider="gemini"` (same endpoint). B always runs regardless of A's success |
| **Impact** | 2x LLM cost per document (both always run). No actual provider fallback |
| **Severity** | Low-medium -- cost inefficiency, false sense of redundancy |

### Issue 4: Per-User Concepts Survive `--reset`

| Aspect | Detail |
|---|---|
| **Where** | `load_seed.py` |
| **Symptom** | Old LLM-created concepts with wrong aliases/missing canonical_unit persist |
| **Root cause** | `--reset` only deletes `user_id IS NULL` concepts; per-user concepts survive |
| **Impact** | Duplicate concepts, stale aliases, polluted search results |
| **Severity** | Dev/testing only -- but blocks clean iteration |

### ~~Issue 5: Duplicate Lab Results from Stage A + B~~ (FIXED 2026-03-06)

**Fixed by:** Post-canonical dedup (`_dedup_by_canonical()` in runner.py). Now merges entities that map to the same canonical concept.

### ~~Issue 6: Single-Bound Reference Ranges Not Displayed~~ (FIXED 2026-03-06)

**Fixed by:** UI now shows single-bound refs (e.g., `<--199.9` or `60-->`) instead of "--". Same-unit passthrough ensures `normalized_value` is set when no conversion is needed.

### ~~Issue 7: No Document Validation~~ (FIXED 2026-03-06)

**Fixed by:** Deep Analyze (on-demand endpoint) can verify all labs. Targeted vision only runs for Tier 3/unmapped labs.

### ~~Issue 8: No End-to-End Confidence Tracking~~ (FIXED 2026-03-06)

**Fixed by:** Confidence system overhaul. Each mapping tier assigns `match_confidence`, blended with `extraction_confidence` via `min()`.

---

## 14. Recommendations

### Priority 1: Fix LLM-Created Concepts (High Impact, Easy)

**Problem:** `_create_new_concept()` doesn't ask for or store `canonical_unit`.

**Fix:**
1. Add `canonical_unit` to `MAPPING_NEW_CONCEPT_PROMPT`:
   ```
   {"canonical_name": "...", "canonical_unit": "cells/uL", "code": "...", ...}
   ```
2. In `_create_new_concept()`, read `parsed.get("canonical_unit")` and store it in both the DB insert and the return dict
3. Passthrough in normalization already handles same-unit case (Pass 1.1)

**Impact:** Fixes CD4+, CD8+, POLY, CD4/CD8RATIO, CHOL.PERCENTILE, and all future LLM-created concepts.

### Priority 2: Fix Prefill Hallucinations (High Impact, Easy)

**Problem:** `gemini-flash-lite` fabricates doctor/hospital names.

**Recommended:** Post-verification -- verify LLM's doctor_name and hospital_name exist in the OCR text. If not found within fuzzy match threshold, set to null.

### ~~Priority 3: LOINC-Based Seed Enrichment~~ (DONE 2026-03-06)

**Fixed by:** `build_seed_from_loinc.py` script. Aliases expanded from 599 to 1,874 across 86 lab concepts using LOINC RELATEDNAMES2, SHORTNAME, CONSUMER_NAME, and 7 language translations.

### Priority 4: Reduce LLM Costs in Layer 3 (Medium Impact, Easy)

**Problem:** Stage B always runs even when Stage A succeeds, costing 2x LLM calls.

**Fix:** Only run Stage B for metadata if Stage A succeeds. Don't use it for gap-filling.

### Priority 5: Expand Seed Coverage (Medium Impact, Medium Effort)

**Problem:** Uncommon tests (CD4+, CD8+, etc.) not in seed -> always go through expensive Tiers 2-4.

**Fix:** Expand `canonical_seed.json` with:
- Immunology panel (CD4+, CD8+, CD4/CD8 ratio, CD3+, NK cells)
- Tumor markers (PSA, CEA, AFP, CA-125, CA 19-9)
- Hormones (Testosterone, Estradiol, Progesterone, Cortisol, Prolactin)
- Autoimmune (ANA, Anti-dsDNA, Rheumatoid Factor, Anti-CCP)
- Hepatitis panel (HBsAg, Anti-HCV, Anti-HBs)

### Priority 6: True Provider Fallback (Low Priority, High Effort)

**Problem:** All layers depend on Gemini (via LiteLLM).

**Fix:** Configure fallback providers in LiteLLM config. Low priority since Gemini has good uptime and LiteLLM already supports fallback chains.

---

## 15. Changelog

### 2026-03-07: Prefect Orchestration + Vision Verify Restructuring

**Prefect integration:**
- **New `app/pipeline/orchestrator.py`** -- Each pipeline layer is a Prefect `@task` with retries and timeouts. Full pipeline is a `@flow(name="document-extraction-pipeline", timeout_seconds=600)`.
- **Self-hosted Prefect server** in `services/infra/docker-compose.yml` -- Dashboard at `:4200`, uses separate `prefect` database.
- **Worker updated** (`app/worker.py`) -- Full pipeline runs use `extraction_pipeline_flow` from orchestrator (Prefect-tracked). Single-layer reruns bypass Prefect.
- **Task retry policies**: OCR (2 retries, 120s timeout), Extraction (1 retry, 180s timeout), Canonical (1 retry, 120s timeout), Vision (1 retry, 120s timeout), Normalization (1 retry, 60s timeout), Embedding (2 retries, 120s timeout).

**Vision restructuring:**

- **Removed Layer 3b (automatic whole-file vision)** -- was running on every document, costing ~$0.003/page and 10.5s avg. 97% of labs were Tier 1 (alias-mapped) and didn't benefit.
- **Added Layer 4b: Targeted Vision** -- runs after canonical mapping, only for Tier 3 (LLM-mapped) or unmapped labs. Uses per-page rendering and targeted prompts. Zero cost for most documents.
- **Added Deep Analyze endpoint** -- `POST /documents/deep-analyze` for on-demand full-document vision verification. Frontend "Deep Analyze" button feeds results into existing batch review UI.
- **Pipeline order changed:** `ingestion -> ocr -> extraction -> canonical -> targeted_vision -> normalization -> embedding` (was: `... -> extraction -> vision_verify -> canonical -> ...`)

**Expected impact:**
- Avg time/doc: ~30s -> ~20s (skip 10.5s vision for 97% of labs)
- Gemini vision calls/doc: 1 (every doc) -> 0 (most docs), 1-3 (Tier 3/unmapped only)
- Cost/doc: ~$0.005 -> ~$0.002

### 2026-03-06: Pipeline Hardening Update

**New features:**
- **Vision Verification layer (Layer 3b)** -- whole-file vision cross-reference (now replaced by targeted vision, see 2026-03-07)
- **Post-canonical dedup** -- merges Stage A/B duplicates after canonical mapping
- **Confidence system overhaul** -- each mapping tier assigns `match_confidence`, blended with `extraction_confidence`
- **Same-unit passthrough** (Pass 1.1) -- ensures `normalized_value` is set when units match
- **Single-bound ref range UI fix** -- displays `<--199.9` or `60-->` instead of "--"
- **DB dedup by canonical_name** -- unique index uses `COALESCE(canonical_name, test_name)`
- **Alias expansion** -- seed expanded with OCR garbles, worldwide variants, comma-format variants
- **LOINC seed enrichment** -- `build_seed_from_loinc.py` enriches 86 lab concepts from LOINC 2.82 (RELATEDNAMES2, SHORTNAME, ConsumerName, 7 languages). Aliases: 599 -> 1,874
- **Comma-reordered search terms** -- `"cholesterol, total"` also tries `"total cholesterol"`

**New files:**
- `app/pipeline/orchestrator.py` -- Prefect flow + tasks wrapping all pipeline layers
- `app/pipeline/layers/targeted_vision.py` -- Targeted per-page vision verification (Layer 4b)
- `app/pipeline/layers/vision_verify.py` -- Legacy whole-file vision (kept for reference, no longer auto-called)
- `app/prompts/vision_verify.py` -- Legacy vision prompt
- `app/models/vision.py` -- VisionVerification models
- `app/seed/build_seed_from_loinc.py` -- LOINC enrichment script

**Modified files:**
- `app/pipeline/runner.py` -- L3b integration, post-canonical dedup, progress updates
- `app/pipeline/layers/normalization.py` -- Same-unit passthrough (Pass 1.1)
- `app/pipeline/layers/canonical.py` -- match_confidence, search term improvements
- `app/utils/unit_converter.py` -- `units_equivalent()` made public
- `app/seed/canonical_seed.json` -- Expanded aliases (OCR garbles, worldwide variants)
- `apps/web/app/dashboard/ai/sandbox/page-client.tsx` -- Single-bound ref range display
- `supabase/schemas/core/13_health_records.sql` -- Dedup index uses canonical_name
- `supabase/schemas/core/31_ai_functions.sql` -- Dedup query + ON CONFLICT uses canonical_name

### 2026-03-02: Initial Analysis

- Initial comprehensive analysis of all 6 pipeline layers
- Documented 6 known issues and 7 recommendations

---

## Appendix: File Reference

| File | Lines | Purpose |
|---|---|---|
| `app/pipeline/runner.py` | ~950 | Main orchestrator, persistence, embedding, post-canonical dedup |
| `app/pipeline/prefill.py` | 150 | Layer 0: prefill metadata |
| `app/pipeline/layers/ocr.py` | 492 | Layer 2: PaddleOCR + GLM OCR |
| `app/pipeline/layers/extraction.py` | 173 | Layer 3: orchestrator + merge + dedup |
| `app/pipeline/layers/extraction_langextract.py` | 298 | Layer 3A: few-shot extraction + grounding |
| `app/pipeline/layers/extraction_instructor.py` | 188 | Layer 3B: structured extraction + metadata |
| `app/pipeline/layers/targeted_vision.py` | ~200 | Layer 4b: targeted per-page vision verification |
| `app/pipeline/layers/vision_verify.py` | 288 | Legacy: whole-file vision (no longer auto-called) |
| `app/pipeline/layers/canonical.py` | ~620 | Layer 4: 4-tier canonical mapping + confidence |
| `app/pipeline/layers/normalization.py` | ~300 | Layer 5: unit conversion + abnormality |
| `app/utils/unit_converter.py` | ~650 | Deterministic conversion + static tables |
| `app/utils/grounding.py` | 195 | OCR text -> bounding box mapping |
| `app/models/extraction.py` | 124 | Pydantic entity models |
| `app/models/vision.py` | ~40 | Vision verification models |
| `app/models/ocr.py` | 43 | OCR result models |
| `app/config.py` | ~90 | Settings (env vars) |
| `app/services/llm_client.py` | ~270 | Multi-provider LLM client (via LiteLLM) |
| `app/services/supabase_client.py` | ~640 | DB client (PostgREST) |
| `app/prompts/extraction.py` | ~180 | Extraction + prefill prompts |
| `app/prompts/vision_verify.py` | ~50 | Vision verification prompt |
| `app/prompts/mapping.py` | ~80 | Canonical mapping prompts |
| `app/prompts/conversion.py` | ~30 | Unit conversion prompt |
| `app/prompts/chat.py` | ~50 | RAG chat prompt |
| `app/seed/canonical_seed.json` | ~4100 | 129 seed concepts (LOINC-enriched aliases, unit conversions) |
| `app/seed/build_seed_from_loinc.py` | ~230 | LOINC enrichment script (reads data/loinc/ CSVs) |
| `app/seed/load_seed.py` | ~80 | Seed loader with --reset |
