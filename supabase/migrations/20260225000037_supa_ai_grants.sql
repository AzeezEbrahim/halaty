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

-- =========================================================================
-- Utility functions: restrict to service_role (prevent token oracle / info leak)
-- =========================================================================

-- generate_share_token: service_role only (prevents token pre-generation for brute-force)
REVOKE ALL ON FUNCTION public.generate_share_token(integer) FROM public;
REVOKE ALL ON FUNCTION public.generate_share_token(integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.generate_share_token(integer) TO service_role;

-- generate_short_code: service_role only
REVOKE ALL ON FUNCTION public.generate_short_code(integer) FROM public;
REVOKE ALL ON FUNCTION public.generate_short_code(integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.generate_short_code(integer) TO service_role;

-- get_tier_limits: service_role only (prevents probing subscription tier details)
REVOKE ALL ON FUNCTION public.get_tier_limits(public.subscription_tier) FROM public;
REVOKE ALL ON FUNCTION public.get_tier_limits(public.subscription_tier) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.get_tier_limits(public.subscription_tier) TO service_role;

-- update_updated_at_column: trigger-only, no direct invocation needed
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM public;
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM authenticated;

-- =========================================================================
-- AI functions: service_role only
-- =========================================================================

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

-- deduct_ai_credits: service_role only (prevents users from calling directly via PostgREST)
REVOKE ALL ON FUNCTION public.deduct_ai_credits(uuid, integer, text, text, uuid) FROM public;
REVOKE ALL ON FUNCTION public.deduct_ai_credits(uuid, integer, text, text, uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.deduct_ai_credits(uuid, integer, text, text, uuid) TO service_role;

-- refund_ai_credits: service_role only
REVOKE ALL ON FUNCTION public.refund_ai_credits(uuid, integer, text, text, uuid) FROM public;
REVOKE ALL ON FUNCTION public.refund_ai_credits(uuid, integer, text, text, uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.refund_ai_credits(uuid, integer, text, text, uuid) TO service_role;

-- admin_upgrade_subscription_tier: service_role only
REVOKE ALL ON FUNCTION public.admin_upgrade_subscription_tier(uuid, public.subscription_tier) FROM public;
REVOKE ALL ON FUNCTION public.admin_upgrade_subscription_tier(uuid, public.subscription_tier) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.admin_upgrade_subscription_tier(uuid, public.subscription_tier) TO service_role;

-- cleanup_expired_2fa_codes: service_role only
REVOKE ALL ON FUNCTION public.cleanup_expired_2fa_codes() FROM public;
REVOKE ALL ON FUNCTION public.cleanup_expired_2fa_codes() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_2fa_codes() TO service_role;

-- Storage/limit check functions: service_role only (prevent cross-user probing)
REVOKE ALL ON FUNCTION public.calculate_user_storage(uuid) FROM public;
REVOKE ALL ON FUNCTION public.calculate_user_storage(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_user_storage(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.update_user_storage_usage(uuid) FROM public;
REVOKE ALL ON FUNCTION public.update_user_storage_usage(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.update_user_storage_usage(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.check_storage_limit(uuid, bigint) FROM public;
REVOKE ALL ON FUNCTION public.check_storage_limit(uuid, bigint) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.check_storage_limit(uuid, bigint) TO service_role;

REVOKE ALL ON FUNCTION public.check_profile_limit(uuid) FROM public;
REVOKE ALL ON FUNCTION public.check_profile_limit(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.check_profile_limit(uuid) TO service_role;

-- Security trigger functions: trigger-only, no direct invocation needed
REVOKE ALL ON FUNCTION public.protect_conversation_share_columns() FROM public;
REVOKE ALL ON FUNCTION public.protect_conversation_share_columns() FROM authenticated;

REVOKE ALL ON FUNCTION public.protect_user_status_column() FROM public;
REVOKE ALL ON FUNCTION public.protect_user_status_column() FROM authenticated;
