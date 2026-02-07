-- Fix: Remove overly permissive anonymous SELECT policy on shares table.
-- This policy allowed any anonymous user to enumerate ALL active shares
-- without knowing the share token. Public share access uses the admin
-- (service_role) client, so this policy is unnecessary.

DROP POLICY IF EXISTS "Anyone can view share by valid token" ON shares;
