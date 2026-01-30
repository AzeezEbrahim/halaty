-- Migration: 00011_subscriptions.sql
-- Purpose: Create subscriptions, ai_credits, ai_credit_transactions, storage_usage tables
-- Layer: Core (Portable PostgreSQL)

-- Subscriptions (user plan and limits)
CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tier subscription_tier NOT NULL DEFAULT 'free',
    status subscription_status NOT NULL DEFAULT 'active',
    polar_subscription_id TEXT, -- Polar.sh subscription ID
    max_profiles INTEGER NOT NULL,
    max_records INTEGER NOT NULL,
    max_storage_bytes BIGINT NOT NULL,
    max_case_studies INTEGER NOT NULL,
    max_shares INTEGER NOT NULL,
    current_period_start TIMESTAMPTZ,
    current_period_end TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT subscriptions_limits_positive CHECK (
        max_profiles > 0 AND
        max_records > 0 AND
        max_storage_bytes > 0 AND
        max_case_studies > 0 AND
        max_shares > 0
    )
);

CREATE INDEX idx_subscriptions_user_id ON subscriptions(user_id);
CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE INDEX idx_subscriptions_polar_id ON subscriptions(polar_subscription_id) WHERE polar_subscription_id IS NOT NULL;

-- AI Credits (monthly credit allocation)
CREATE TABLE ai_credits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    credits_remaining INTEGER NOT NULL DEFAULT 0,
    credits_monthly_allocation INTEGER NOT NULL,
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT ai_credits_remaining_non_negative CHECK (credits_remaining >= 0),
    CONSTRAINT ai_credits_allocation_positive CHECK (credits_monthly_allocation > 0),
    CONSTRAINT ai_credits_period_order CHECK (period_start < period_end)
);

CREATE INDEX idx_ai_credits_user_id ON ai_credits(user_id);
CREATE INDEX idx_ai_credits_period ON ai_credits(period_start, period_end);

-- AI Credit Transactions (usage log)
CREATE TABLE ai_credit_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    credits_used INTEGER NOT NULL,
    operation TEXT NOT NULL, -- ocr, summary, analysis, etc.
    reference_type TEXT, -- document, imaging
    reference_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT ai_credit_transactions_credits_positive CHECK (credits_used > 0)
);

CREATE INDEX idx_ai_credit_transactions_user_id ON ai_credit_transactions(user_id);
CREATE INDEX idx_ai_credit_transactions_created_at ON ai_credit_transactions(created_at DESC);
CREATE INDEX idx_ai_credit_transactions_operation ON ai_credit_transactions(operation);

-- Storage Usage (tracking storage by category)
CREATE TABLE storage_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    documents_bytes BIGINT NOT NULL DEFAULT 0,
    imaging_bytes BIGINT NOT NULL DEFAULT 0,
    avatars_bytes BIGINT NOT NULL DEFAULT 0,
    medications_bytes BIGINT NOT NULL DEFAULT 0,
    thumbnails_bytes BIGINT NOT NULL DEFAULT 0,
    total_bytes BIGINT GENERATED ALWAYS AS (
        documents_bytes + imaging_bytes + avatars_bytes + medications_bytes + thumbnails_bytes
    ) STORED,
    documents_count INTEGER NOT NULL DEFAULT 0,
    imaging_studies_count INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT storage_usage_bytes_non_negative CHECK (
        documents_bytes >= 0 AND
        imaging_bytes >= 0 AND
        avatars_bytes >= 0 AND
        medications_bytes >= 0 AND
        thumbnails_bytes >= 0
    ),
    CONSTRAINT storage_usage_counts_non_negative CHECK (
        documents_count >= 0 AND
        imaging_studies_count >= 0
    )
);

CREATE INDEX idx_storage_usage_user_id ON storage_usage(user_id);

COMMENT ON TABLE subscriptions IS 'User subscription tier and resource limits';
COMMENT ON TABLE ai_credits IS 'Monthly AI credit allocation and balance';
COMMENT ON TABLE ai_credit_transactions IS 'Log of AI credit usage';
COMMENT ON TABLE storage_usage IS 'Aggregated storage usage by category';
COMMENT ON COLUMN storage_usage.total_bytes IS 'Computed sum of all storage categories';
