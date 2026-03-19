-- ==========================================================================
-- FILE: 54_rls_documents.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for documents
--
-- TABLES: documents
-- DEPENDS ON: 50_auth_helpers
-- ==========================================================================

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

-- Service role
CREATE POLICY "Service role has full access to documents" ON public.documents
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Users
CREATE POLICY "Users can view own documents" ON public.documents
    FOR SELECT USING (auth_owns_profile(profile_id));

CREATE POLICY "Users can create documents for own profiles" ON public.documents
    FOR INSERT WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can update own documents" ON public.documents
    FOR UPDATE USING (auth_owns_profile(profile_id))
    WITH CHECK (auth_owns_profile(profile_id));

CREATE POLICY "Users can delete own documents" ON public.documents
    FOR DELETE USING (auth_owns_profile(profile_id));
