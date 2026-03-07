-- ==========================================================================
-- FILE: 90_ai_grants.sql
-- SCHEMA: supabase
-- DESCRIPTION: REVOKE/GRANT for AI service-role-only functions
--
-- FUNCTIONS: save_extraction_results, match_document_embeddings
-- DEPENDS ON: core/31_ai_functions
--
-- NOTES:
--   - These functions should only be callable by the service_role
--   - Prevents authenticated users from calling them directly via PostgREST
-- ==========================================================================

-- save_extraction_results: service_role only
REVOKE ALL ON FUNCTION public.save_extraction_results(uuid, uuid, jsonb, text) FROM public;
REVOKE ALL ON FUNCTION public.save_extraction_results(uuid, uuid, jsonb, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.save_extraction_results(uuid, uuid, jsonb, text) TO service_role;

-- match_document_embeddings: service_role only
REVOKE ALL ON FUNCTION public.match_document_embeddings(extensions.vector, uuid, float, int) FROM public;
REVOKE ALL ON FUNCTION public.match_document_embeddings(extensions.vector, uuid, float, int) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.match_document_embeddings(extensions.vector, uuid, float, int) TO service_role;

-- match_canonical_concepts: service_role only
REVOKE ALL ON FUNCTION public.match_canonical_concepts(extensions.vector, text, uuid, float, int) FROM public;
REVOKE ALL ON FUNCTION public.match_canonical_concepts(extensions.vector, text, uuid, float, int) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.match_canonical_concepts(extensions.vector, text, uuid, float, int) TO service_role;

-- Pipeline monitoring stats: service_role only (sandbox dashboard)
REVOKE ALL ON FUNCTION public.pipeline_job_stats() FROM public;
REVOKE ALL ON FUNCTION public.pipeline_job_stats() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.pipeline_job_stats() TO service_role;

REVOKE ALL ON FUNCTION public.pipeline_lab_stats() FROM public;
REVOKE ALL ON FUNCTION public.pipeline_lab_stats() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.pipeline_lab_stats() TO service_role;

REVOKE ALL ON FUNCTION public.pipeline_mapping_stats() FROM public;
REVOKE ALL ON FUNCTION public.pipeline_mapping_stats() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.pipeline_mapping_stats() TO service_role;
