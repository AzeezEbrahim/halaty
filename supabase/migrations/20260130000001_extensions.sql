-- Migration: 00001_extensions.sql
-- Purpose: Enable required PostgreSQL extensions
-- Layer: Core (Portable PostgreSQL)

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enable cryptographic functions (for password hashing, tokens)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
