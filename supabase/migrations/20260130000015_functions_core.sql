-- Migration: 00015_functions_core.sql
-- Purpose: Create core PostgreSQL functions (portable)
-- Layer: Core (Portable PostgreSQL)

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION update_updated_at_column IS 'Trigger function to auto-update updated_at column';

-- Function to generate a URL-safe share token
CREATE OR REPLACE FUNCTION generate_share_token(length INTEGER DEFAULT 32)
RETURNS TEXT AS $$
DECLARE
    chars TEXT := 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    result TEXT := '';
    i INTEGER;
BEGIN
    FOR i IN 1..length LOOP
        result := result || substr(chars, floor(random() * length(chars))::integer + 1, 1);
    END LOOP;
    RETURN result;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION generate_share_token IS 'Generate URL-safe random token for sharing';

-- Function to generate a short code for manual entry
CREATE OR REPLACE FUNCTION generate_short_code(length INTEGER DEFAULT 6)
RETURNS TEXT AS $$
DECLARE
    -- Exclude confusing characters: 0/O, 1/I/l
    chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    result TEXT := '';
    i INTEGER;
BEGIN
    FOR i IN 1..length LOOP
        result := result || substr(chars, floor(random() * length(chars))::integer + 1, 1);
    END LOOP;
    RETURN result;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION generate_short_code IS 'Generate short code for manual share entry (excludes confusing chars)';

-- Function to get default subscription limits by tier
CREATE OR REPLACE FUNCTION get_tier_limits(tier_name subscription_tier)
RETURNS TABLE(
    max_profiles INTEGER,
    max_records INTEGER,
    max_storage_bytes BIGINT,
    max_case_studies INTEGER,
    max_shares INTEGER,
    ai_credits_monthly INTEGER
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        CASE tier_name
            WHEN 'free' THEN 1
            WHEN 'basic' THEN 1
            WHEN 'family' THEN 6
        END,
        CASE tier_name
            WHEN 'free' THEN 10
            WHEN 'basic' THEN 100
            WHEN 'family' THEN 500
        END,
        CASE tier_name
            WHEN 'free' THEN 104857600::BIGINT -- 100MB
            WHEN 'basic' THEN 10737418240::BIGINT -- 10GB
            WHEN 'family' THEN 53687091200::BIGINT -- 50GB
        END,
        CASE tier_name
            WHEN 'free' THEN 1
            WHEN 'basic' THEN 10
            WHEN 'family' THEN 50
        END,
        CASE tier_name
            WHEN 'free' THEN 1
            WHEN 'basic' THEN 10
            WHEN 'family' THEN 50
        END,
        CASE tier_name
            WHEN 'free' THEN 5
            WHEN 'basic' THEN 50
            WHEN 'family' THEN 200
        END;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

COMMENT ON FUNCTION get_tier_limits IS 'Return default resource limits for a subscription tier';
