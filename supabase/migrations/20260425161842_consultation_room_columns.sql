-- Live Case Room: add consultation columns to public.shares.
-- These mirror the additions in supabase/schemas/core/16_sharing.sql; this
-- file exists because db:build is name-stable and won't re-apply changes to
-- already-applied migration files.

ALTER TABLE public.shares
  ADD COLUMN IF NOT EXISTS room_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS room_name text,
  ADD COLUMN IF NOT EXISTS room_settings jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'shares_room_name_key'
      AND conrelid = 'public.shares'::regclass
  ) THEN
    ALTER TABLE public.shares
      ADD CONSTRAINT shares_room_name_key UNIQUE (room_name);
  END IF;
END$$;

COMMENT ON COLUMN public.shares.room_enabled IS
  'Whether the consultation room attached to this share is currently open';
COMMENT ON COLUMN public.shares.room_name IS
  'LiveKit room name (random slug). Stable across enable/disable until regenerated.';
