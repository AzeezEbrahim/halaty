-- ==========================================================================
-- FILE: 29_foreign_keys.sql
-- SCHEMA: core
-- DESCRIPTION: All cross-table foreign key constraints
--
-- DEPENDS ON: 10_users through 21_security (all table files)
--
-- NOTES:
--   - Separated to avoid circular dependency issues (users ↔ profiles)
--   - Every FK in the database is defined here — none inline in CREATE TABLE
--   - Ordering: roughly follows table definition order
-- ==========================================================================

-- users → profiles (circular, deferred via SET NULL)
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_active_profile_fk FOREIGN KEY (active_profile_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- profiles → users
ALTER TABLE ONLY public.profiles
    ADD CONSTRAINT profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- documents → profiles
ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- imaging_studies → profiles
ALTER TABLE ONLY public.imaging_studies
    ADD CONSTRAINT imaging_studies_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- imaging_series → imaging_studies
ALTER TABLE ONLY public.imaging_series
    ADD CONSTRAINT imaging_series_study_id_fkey FOREIGN KEY (study_id) REFERENCES public.imaging_studies(id) ON DELETE CASCADE;

-- imaging_instances → imaging_series
ALTER TABLE ONLY public.imaging_instances
    ADD CONSTRAINT imaging_instances_series_id_fkey FOREIGN KEY (series_id) REFERENCES public.imaging_series(id) ON DELETE CASCADE;

-- lab_results → documents, profiles
ALTER TABLE ONLY public.lab_results
    ADD CONSTRAINT lab_results_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.lab_results
    ADD CONSTRAINT lab_results_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- vital_signs → profiles, documents
ALTER TABLE ONLY public.vital_signs
    ADD CONSTRAINT vital_signs_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.vital_signs
    ADD CONSTRAINT vital_signs_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE SET NULL;

-- diagnoses → documents, profiles
ALTER TABLE ONLY public.diagnoses
    ADD CONSTRAINT diagnoses_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.diagnoses
    ADD CONSTRAINT diagnoses_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- medications → profiles, documents, imaging_studies
ALTER TABLE ONLY public.medications
    ADD CONSTRAINT medications_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.medications
    ADD CONSTRAINT medications_prescription_document_id_fkey FOREIGN KEY (prescription_document_id) REFERENCES public.documents(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.medications
    ADD CONSTRAINT medications_related_imaging_id_fkey FOREIGN KEY (related_imaging_id) REFERENCES public.imaging_studies(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.medications
    ADD CONSTRAINT medications_source_document_id_fkey FOREIGN KEY (source_document_id) REFERENCES public.documents(id) ON DELETE SET NULL;

-- case_studies → profiles, users, voice_notes
ALTER TABLE ONLY public.case_studies
    ADD CONSTRAINT case_studies_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_studies
    ADD CONSTRAINT case_studies_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_studies
    ADD CONSTRAINT case_studies_voice_note_id_fkey FOREIGN KEY (voice_note_id) REFERENCES public.voice_notes(id) ON DELETE SET NULL;

-- case_study_items → case_studies, documents, imaging_studies, medications, self
ALTER TABLE ONLY public.case_study_items
    ADD CONSTRAINT case_study_items_case_study_id_fkey FOREIGN KEY (case_study_id) REFERENCES public.case_studies(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_study_items
    ADD CONSTRAINT case_study_items_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_study_items
    ADD CONSTRAINT case_study_items_imaging_study_id_fkey FOREIGN KEY (imaging_study_id) REFERENCES public.imaging_studies(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_study_items
    ADD CONSTRAINT case_study_items_medication_id_fkey FOREIGN KEY (medication_id) REFERENCES public.medications(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.case_study_items
    ADD CONSTRAINT case_study_items_linked_imaging_item_id_fkey FOREIGN KEY (linked_imaging_item_id) REFERENCES public.case_study_items(id) ON DELETE SET NULL;

-- shares → case_studies
ALTER TABLE ONLY public.shares
    ADD CONSTRAINT shares_case_study_id_fkey FOREIGN KEY (case_study_id) REFERENCES public.case_studies(id) ON DELETE CASCADE;

-- share_access_logs → shares
ALTER TABLE ONLY public.share_access_logs
    ADD CONSTRAINT share_access_logs_share_id_fkey FOREIGN KEY (share_id) REFERENCES public.shares(id) ON DELETE CASCADE;

-- share_export_jobs → shares
ALTER TABLE ONLY public.share_export_jobs
    ADD CONSTRAINT share_export_jobs_share_id_fkey FOREIGN KEY (share_id) REFERENCES public.shares(id) ON DELETE CASCADE;

-- subscriptions → users
ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- ai_credits → users
ALTER TABLE ONLY public.ai_credits
    ADD CONSTRAINT ai_credits_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- ai_credit_transactions → users
ALTER TABLE ONLY public.ai_credit_transactions
    ADD CONSTRAINT ai_credit_transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- storage_usage → users
ALTER TABLE ONLY public.storage_usage
    ADD CONSTRAINT storage_usage_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- notifications → users
ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- processing_jobs → documents, imaging_studies
ALTER TABLE ONLY public.processing_jobs
    ADD CONSTRAINT processing_jobs_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.processing_jobs
    ADD CONSTRAINT processing_jobs_imaging_study_id_fkey FOREIGN KEY (imaging_study_id) REFERENCES public.imaging_studies(id) ON DELETE CASCADE;

-- audit_logs → users
ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

-- voice_notes → profiles, users
ALTER TABLE ONLY public.voice_notes
    ADD CONSTRAINT voice_notes_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.voice_notes
    ADD CONSTRAINT voice_notes_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- email_2fa_codes → users
ALTER TABLE ONLY public.email_2fa_codes
    ADD CONSTRAINT email_2fa_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

-- document_embeddings → documents, profiles
ALTER TABLE ONLY public.document_embeddings
    ADD CONSTRAINT document_embeddings_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.document_embeddings
    ADD CONSTRAINT document_embeddings_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- extraction_sources → documents, profiles
ALTER TABLE ONLY public.extraction_sources
    ADD CONSTRAINT extraction_sources_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.extraction_sources
    ADD CONSTRAINT extraction_sources_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- conversations → users, profiles
ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.conversations
    ADD CONSTRAINT conversations_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

-- chat_messages → conversations
ALTER TABLE ONLY public.chat_messages
    ADD CONSTRAINT chat_messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;

-- chat_attachments → chat_messages, conversations
ALTER TABLE ONLY public.chat_attachments
    ADD CONSTRAINT chat_attachments_message_id_fkey FOREIGN KEY (message_id) REFERENCES public.chat_messages(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.chat_attachments
    ADD CONSTRAINT chat_attachments_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE;

-- canonical_concepts → users (per-user concepts)
ALTER TABLE ONLY public.canonical_concepts
    ADD CONSTRAINT canonical_concepts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
