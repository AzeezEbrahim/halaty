-- ==========================================================================
-- FILE: 00_extensions.sql
-- SCHEMA: core
-- DESCRIPTION: PostgreSQL extensions required by the application
--
-- EXTENSIONS: uuid-ossp, pgcrypto, pgvector
-- DEPENDS ON: (none — must load first)
--
-- NOTES:
--   - uuid-ossp and pgcrypto provide gen_random_uuid() and hashing
--   - pgvector (vector) enables AI embedding similarity search
--   - All extensions installed in the "extensions" schema
-- ==========================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
