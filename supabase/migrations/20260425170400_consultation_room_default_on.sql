-- Flip the consultation room default to ON. New shares now have the room
-- ready immediately; the patient can still disable from their dashboard.
-- Existing shares get backfilled to true so the dashboard shows them as
-- "live" without each patient having to manually toggle.

ALTER TABLE public.shares
  ALTER COLUMN room_enabled SET DEFAULT true;

UPDATE public.shares
SET room_enabled = true
WHERE room_enabled = false;
