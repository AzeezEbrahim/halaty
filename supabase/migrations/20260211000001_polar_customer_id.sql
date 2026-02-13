-- Migration: Add polar_customer_id to subscriptions
-- Purpose: Store Polar customer ID for portal redirects and customer management

ALTER TABLE subscriptions
ADD COLUMN polar_customer_id TEXT;

CREATE INDEX idx_subscriptions_polar_customer_id
ON subscriptions(polar_customer_id)
WHERE polar_customer_id IS NOT NULL;

COMMENT ON COLUMN subscriptions.polar_customer_id IS 'Polar.sh customer ID for portal access';
