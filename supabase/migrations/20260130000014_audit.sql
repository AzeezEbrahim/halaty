-- Migration: 00014_audit.sql
-- Purpose: Create audit_logs table for tracking data changes
-- Layer: Core (Portable PostgreSQL)

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL, -- Actor (NULL for system actions)
    action TEXT NOT NULL, -- insert, update, delete
    entity_type TEXT NOT NULL, -- Table name
    entity_id UUID NOT NULL, -- Row ID
    old_values JSONB, -- Before values (NULL for insert)
    new_values JSONB, -- After values (NULL for delete)
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT audit_logs_action_valid CHECK (action IN ('insert', 'update', 'delete'))
);

CREATE INDEX idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);

-- Partitioning hint: Consider partitioning by created_at for large-scale deployments
COMMENT ON TABLE audit_logs IS 'Record of data changes for security and compliance';
COMMENT ON COLUMN audit_logs.user_id IS 'User who performed the action (NULL for system)';
COMMENT ON COLUMN audit_logs.old_values IS 'State before change (NULL for INSERT)';
COMMENT ON COLUMN audit_logs.new_values IS 'State after change (NULL for DELETE)';
