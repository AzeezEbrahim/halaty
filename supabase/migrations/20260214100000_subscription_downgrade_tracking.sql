-- Track when a subscription was downgraded (for grace period calculations)
-- Used to give users a 30-day grace period on shares after downgrade.

ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS downgraded_at TIMESTAMPTZ;

COMMENT ON COLUMN subscriptions.downgraded_at IS 'Timestamp when the user was downgraded to free tier. Used for 30-day share grace period. Cleared on re-upgrade.';
