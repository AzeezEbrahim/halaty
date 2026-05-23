-- ==========================================================================
-- FILE: 23_waitlist.sql
-- SCHEMA: core
-- DESCRIPTION: Pre-launch waitlist — emails collected while new-account
--              registration is paused, so people can be notified when it reopens.
--
-- TABLES: waitlist
-- DEPENDS ON: 00_extensions
--
-- NOTES:
--   - No FK to users — these are prospects, not accounts.
--   - Email is stored lowercased/trimmed by the server action; UNIQUE dedupes.
--   - RLS in schemas/supabase/65_rls_waitlist.sql (service-role only).
-- ==========================================================================

CREATE TABLE public.waitlist (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    locale text,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT waitlist_pkey PRIMARY KEY (id),
    CONSTRAINT waitlist_email_key UNIQUE (email)
);
COMMENT ON TABLE public.waitlist IS 'Emails collected while registration is paused; export to notify when sign-ups reopen.';

CREATE INDEX idx_waitlist_created_at ON public.waitlist USING btree (created_at DESC);
