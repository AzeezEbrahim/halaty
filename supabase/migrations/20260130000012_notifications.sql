-- Migration: 00012_notifications.sql
-- Purpose: Create notifications table
-- Layer: Core (Portable PostgreSQL)

CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type notification_type NOT NULL,
    priority notification_priority NOT NULL DEFAULT 'normal',
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    reference_type TEXT, -- document, share, subscription, etc.
    reference_id UUID,
    read_at TIMESTAMPTZ,
    dismissed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT notifications_title_length CHECK (char_length(title) BETWEEN 1 AND 255)
);

CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_unread ON notifications(user_id, created_at DESC) WHERE read_at IS NULL;
CREATE INDEX idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX idx_notifications_type ON notifications(type);

COMMENT ON TABLE notifications IS 'System messages and alerts for users';
COMMENT ON COLUMN notifications.read_at IS 'Timestamp when user read the notification';
COMMENT ON COLUMN notifications.dismissed_at IS 'Timestamp when user dismissed the notification';
