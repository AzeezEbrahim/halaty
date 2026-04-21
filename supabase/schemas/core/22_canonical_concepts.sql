-- ==========================================================================
-- FILE: 22_canonical_concepts.sql
-- SCHEMA: core
-- DESCRIPTION: Canonical medical concepts for entity mapping
--
-- DEPENDS ON: 00_extensions (pgvector, gen_random_uuid)
--
-- NOTES:
--   - Global seed rows: user_id IS NULL (~200-300 from canonical_seed.json)
--   - Per-user additions: user_id IS NOT NULL (grows as user uploads documents)
--   - Used by AI pipeline v3 for embedding-based canonical mapping
-- ==========================================================================

CREATE TABLE public.canonical_concepts (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    user_id uuid,
    concept_type text NOT NULL
        CHECK (concept_type IN ('lab_test', 'medication', 'diagnosis', 'vital_sign')),
    canonical_name text NOT NULL,
    canonical_code text,
    code_system text,
    aliases text[] DEFAULT '{}',
    category text,
    canonical_unit text,
    embedding extensions.vector(768),
    metadata jsonb DEFAULT '{}',
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

-- Unique indexes: prevent duplicate canonical names per scope
CREATE UNIQUE INDEX canonical_concepts_global_unique
    ON public.canonical_concepts (concept_type, canonical_name)
    WHERE user_id IS NULL;

CREATE UNIQUE INDEX canonical_concepts_user_unique
    ON public.canonical_concepts (user_id, concept_type, canonical_name)
    WHERE user_id IS NOT NULL;

-- HNSW index for vector similarity search
CREATE INDEX canonical_concepts_embedding_idx
    ON public.canonical_concepts
    USING hnsw (embedding extensions.vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- GIN index on aliases for exact lookups
CREATE INDEX canonical_concepts_aliases_idx
    ON public.canonical_concepts USING gin (aliases);

-- Btree indexes for filtering
CREATE INDEX canonical_concepts_concept_type_idx
    ON public.canonical_concepts (concept_type);

CREATE INDEX canonical_concepts_user_id_idx
    ON public.canonical_concepts (user_id)
    WHERE user_id IS NOT NULL;
