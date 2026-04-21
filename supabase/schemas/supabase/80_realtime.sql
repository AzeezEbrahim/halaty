-- ==========================================================================
-- FILE: 80_realtime.sql
-- SCHEMA: supabase
-- DESCRIPTION: Supabase Realtime publication configuration
--
-- TABLES: notifications, processing_jobs
-- DEPENDS ON: core/18_storage_and_audit
--
-- NOTES:
--   - notifications: real-time alerts in the UI
--   - processing_jobs: live status updates during OCR/AI processing
-- ==========================================================================

ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.processing_jobs;
