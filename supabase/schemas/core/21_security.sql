-- ==========================================================================
-- FILE: 21_security.sql
-- SCHEMA: core
-- DESCRIPTION: Email-based 2FA verification codes
--
-- TABLES: email_2fa_codes
-- DEPENDS ON: 00_extensions
--
-- NOTES:
--   - Codes are short-lived (expire after a few minutes)
--   - Cleanup function is in 30_functions.sql
--   - FK to users is in 29_foreign_keys.sql
-- ==========================================================================

CREATE TABLE public.email_2fa_codes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    code text NOT NULL,
    expires_at timestamptz NOT NULL,
    used boolean DEFAULT false NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT email_2fa_codes_pkey PRIMARY KEY (id)
);

CREATE INDEX idx_email_2fa_codes_user_id ON public.email_2fa_codes USING btree (user_id);
CREATE INDEX idx_email_2fa_codes_expires_at ON public.email_2fa_codes USING btree (expires_at);
