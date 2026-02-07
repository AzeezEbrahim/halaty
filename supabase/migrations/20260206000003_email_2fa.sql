-- Email 2FA: add column + codes table
-- Adds optional email-based two-factor authentication

-- Add email_2fa_enabled flag to users table
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS email_2fa_enabled BOOLEAN NOT NULL DEFAULT FALSE;

-- Table to store 2FA verification codes
CREATE TABLE IF NOT EXISTS public.email_2fa_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for fast lookups by user
CREATE INDEX IF NOT EXISTS idx_email_2fa_codes_user_id ON public.email_2fa_codes(user_id);

-- RLS: service role only (all operations go through server actions with admin client)
ALTER TABLE public.email_2fa_codes ENABLE ROW LEVEL SECURITY;

-- No RLS policies = only service_role can access (exactly what we want)

-- Cleanup function: delete expired/used codes older than 1 hour
CREATE OR REPLACE FUNCTION public.cleanup_expired_2fa_codes()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  DELETE FROM public.email_2fa_codes
  WHERE expires_at < now() - INTERVAL '1 hour'
     OR (used = TRUE AND created_at < now() - INTERVAL '1 hour');
END;
$$;
