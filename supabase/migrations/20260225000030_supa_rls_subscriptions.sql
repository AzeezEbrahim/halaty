-- ==========================================================================
-- FILE: 60_rls_subscriptions.sql
-- SCHEMA: supabase
-- DESCRIPTION: Row Level Security for subscriptions and AI credits
--
-- TABLES: subscriptions, ai_credits, ai_credit_transactions, billing_webhook_events
-- DEPENDS ON: 50_auth_helpers
-- ==========================================================================

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_credits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_webhook_events ENABLE ROW LEVEL SECURITY;

-- Service role
CREATE POLICY "Service role has full access to subscriptions" ON public.subscriptions
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to ai_credits" ON public.ai_credits
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to ai_credit_transactions" ON public.ai_credit_transactions
    FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role has full access to billing_webhook_events" ON public.billing_webhook_events
    FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Users (read-only for subscriptions and credits)
CREATE POLICY "Users can view own subscription" ON public.subscriptions
    FOR SELECT USING (auth_is_user(user_id));

CREATE POLICY "Users can view own AI credits" ON public.ai_credits
    FOR SELECT USING (auth_is_user(user_id));

CREATE POLICY "Users can view own AI credit transactions" ON public.ai_credit_transactions
    FOR SELECT USING (auth_is_user(user_id));
