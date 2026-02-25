-- ==========================================================================
-- FILE: 17_subscriptions.sql
-- SCHEMA: core
-- DESCRIPTION: Subscription tiers, AI credit allocation and usage
--
-- TABLES: subscriptions, ai_credits, ai_credit_transactions
-- DEPENDS ON: 00_extensions, 01_enums
--
-- NOTES:
--   - Subscription limits are the source of truth for what each tier allows
--   - ai_credits tracks monthly allocation and remaining balance
--   - ai_credit_transactions is an append-only usage log
--   - FKs are in 29_foreign_keys.sql
-- ==========================================================================

CREATE TABLE public.subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    tier public.subscription_tier DEFAULT 'free'::public.subscription_tier NOT NULL,
    status public.subscription_status DEFAULT 'active'::public.subscription_status NOT NULL,
    polar_subscription_id text,
    max_profiles integer NOT NULL,
    max_storage_bytes bigint NOT NULL,
    max_case_studies integer NOT NULL,
    max_shares integer NOT NULL,
    current_period_start timestamptz,
    current_period_end timestamptz,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    polar_customer_id text,
    max_documents integer DEFAULT 50 NOT NULL,
    max_dicom_studies integer DEFAULT 5 NOT NULL,
    max_ocr_pages_monthly integer DEFAULT 20 NOT NULL,
    max_voice_note_duration_seconds integer DEFAULT 300 NOT NULL,
    max_case_study_records integer DEFAULT 5 NOT NULL,
    max_voice_notes integer DEFAULT 10 NOT NULL,
    max_medications integer DEFAULT 50 NOT NULL,
    downgraded_at timestamptz,
    CONSTRAINT subscriptions_pkey PRIMARY KEY (id),
    CONSTRAINT subscriptions_user_id_key UNIQUE (user_id),
    CONSTRAINT subscriptions_limits_positive CHECK (max_profiles > 0 AND max_storage_bytes > 0 AND max_case_studies > 0 AND max_shares > 0)
);
COMMENT ON TABLE public.subscriptions IS 'User subscription tier and resource limits';
COMMENT ON COLUMN public.subscriptions.polar_customer_id IS 'Polar.sh customer ID for portal access';
COMMENT ON COLUMN public.subscriptions.max_documents IS 'Maximum number of document uploads';
COMMENT ON COLUMN public.subscriptions.max_dicom_studies IS 'Maximum number of DICOM imaging studies';
COMMENT ON COLUMN public.subscriptions.max_ocr_pages_monthly IS 'Maximum OCR pages per month';
COMMENT ON COLUMN public.subscriptions.max_voice_note_duration_seconds IS 'Maximum duration per voice recording in seconds';
COMMENT ON COLUMN public.subscriptions.max_case_study_records IS 'Maximum records per case study';
COMMENT ON COLUMN public.subscriptions.max_voice_notes IS 'Maximum number of voice notes';
COMMENT ON COLUMN public.subscriptions.max_medications IS 'Maximum number of medications';
COMMENT ON COLUMN public.subscriptions.downgraded_at IS 'Timestamp when the user was downgraded to free tier. Used for 30-day share grace period. Cleared on re-upgrade.';

CREATE INDEX idx_subscriptions_user_id ON public.subscriptions USING btree (user_id);
CREATE INDEX idx_subscriptions_status ON public.subscriptions USING btree (status);
CREATE INDEX idx_subscriptions_polar_id ON public.subscriptions USING btree (polar_subscription_id) WHERE (polar_subscription_id IS NOT NULL);
CREATE INDEX idx_subscriptions_polar_customer_id ON public.subscriptions USING btree (polar_customer_id) WHERE (polar_customer_id IS NOT NULL);

-- ---------------------------------------------------------------------------

CREATE TABLE public.ai_credits (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    credits_remaining integer DEFAULT 0 NOT NULL,
    credits_monthly_allocation integer NOT NULL,
    period_start timestamptz NOT NULL,
    period_end timestamptz NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT ai_credits_pkey PRIMARY KEY (id),
    CONSTRAINT ai_credits_remaining_non_negative CHECK (credits_remaining >= 0),
    CONSTRAINT ai_credits_allocation_positive CHECK (credits_monthly_allocation > 0),
    CONSTRAINT ai_credits_period_order CHECK (period_start < period_end)
);
COMMENT ON TABLE public.ai_credits IS 'Monthly AI credit allocation and balance';

CREATE INDEX idx_ai_credits_user_id ON public.ai_credits USING btree (user_id);
CREATE INDEX idx_ai_credits_period ON public.ai_credits USING btree (period_start, period_end);

-- ---------------------------------------------------------------------------

CREATE TABLE public.ai_credit_transactions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    credits_used integer NOT NULL,
    operation text NOT NULL,
    reference_type text,
    reference_id uuid,
    created_at timestamptz DEFAULT now() NOT NULL,
    CONSTRAINT ai_credit_transactions_pkey PRIMARY KEY (id),
    CONSTRAINT ai_credit_transactions_credits_positive CHECK (credits_used > 0)
);
COMMENT ON TABLE public.ai_credit_transactions IS 'Log of AI credit usage';

CREATE INDEX idx_ai_credit_transactions_user_id ON public.ai_credit_transactions USING btree (user_id);
CREATE INDEX idx_ai_credit_transactions_operation ON public.ai_credit_transactions USING btree (operation);
CREATE INDEX idx_ai_credit_transactions_created_at ON public.ai_credit_transactions USING btree (created_at DESC);
