-- ==========================================================================
-- Locks a PUBLIC DEMO database, so visitors can look but not change anything.
--
-- NEVER run this on a database with real users. `pnpm demo:cloud` runs it for
-- you, after checking that the demo account is the only user.
--
-- It works in the database because that is the one place every change passes
-- through: the app, its server code that uses the service key, and anyone who
-- calls the Supabase API directly.
--
-- Unlock: DROP SCHEMA demo CASCADE;
-- ==========================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS demo;

-- Supabase's API sets request.jwt.claims on every request, whatever the key.
-- Direct SQL connections (setup, migrations) don't have it and still work.
CREATE OR REPLACE FUNCTION demo.block_api_changes() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF coalesce(current_setting('request.jwt.claims', true), '') <> '' THEN
    RAISE EXCEPTION 'This demo is read-only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  tbl regclass;
BEGIN
  FOR tbl IN
    SELECT c.oid::regclass FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relispartition
      AND c.relname <> 'waitlist' -- people can still ask to be told about sign-ups
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS demo_read_only ON %s', tbl);
    EXECUTE format(
      'CREATE TRIGGER demo_read_only BEFORE INSERT OR UPDATE OR DELETE ON %s
       FOR EACH STATEMENT EXECUTE FUNCTION demo.block_api_changes()', tbl);
  END LOOP;
END;
$$;

-- Accounts: no new sign-ups, and nobody can change the demo login. Signing in
-- still works, because it only touches other columns.
CREATE OR REPLACE FUNCTION demo.protect_accounts() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF session_user <> 'postgres' AND (
    TG_OP = 'INSERT'
    OR NEW.email IS DISTINCT FROM OLD.email
    OR NEW.phone IS DISTINCT FROM OLD.phone
    OR NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password
    OR NEW.raw_user_meta_data IS DISTINCT FROM OLD.raw_user_meta_data
    OR coalesce(NEW.email_change, '') <> ''
    OR coalesce(NEW.phone_change, '') <> ''
  ) THEN
    RAISE EXCEPTION 'This demo is read-only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS demo_protect_accounts ON auth.users;
CREATE TRIGGER demo_protect_accounts BEFORE INSERT OR UPDATE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION demo.protect_accounts();

-- Files: viewing only.
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND cmd <> 'SELECT'
  LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects', pol.policyname);
  END LOOP;
END;
$$;

COMMIT;
