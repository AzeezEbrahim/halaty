-- Chat enhancements: archive, share, attachments, context references
-- Depends on: 20260215000010_supa_ai_service_schema.sql

-- 1. Add columns to conversations
ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS share_token text UNIQUE,
  ADD COLUMN IF NOT EXISTS shared_at timestamptz;

-- 2. Add columns to chat_messages
ALTER TABLE chat_messages
  ADD COLUMN IF NOT EXISTS context_references jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]';

-- 3. Create chat_attachments table
CREATE TABLE IF NOT EXISTS chat_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size_bytes bigint NOT NULL DEFAULT 0,
  mime_type text NOT NULL DEFAULT 'application/octet-stream',
  storage_bucket text NOT NULL DEFAULT 'documents',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Indexes
CREATE INDEX IF NOT EXISTS idx_conversations_user_archived
  ON conversations (user_id, is_archived);

CREATE INDEX IF NOT EXISTS idx_conversations_share_token
  ON conversations (share_token) WHERE share_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_chat_attachments_message
  ON chat_attachments (message_id);

CREATE INDEX IF NOT EXISTS idx_chat_attachments_conversation
  ON chat_attachments (conversation_id);

-- 5. RLS policies for chat_attachments
ALTER TABLE chat_attachments ENABLE ROW LEVEL SECURITY;

-- Service role full access
CREATE POLICY "Service role full access on chat_attachments"
  ON chat_attachments
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Authenticated users can view attachments for their conversations
CREATE POLICY "Users can view own chat_attachments"
  ON chat_attachments
  FOR SELECT
  TO authenticated
  USING (
    conversation_id IN (
      SELECT id FROM conversations WHERE user_id = (
        SELECT id FROM users WHERE external_auth_id = auth.uid()
      )
    )
  );

-- Authenticated users can insert attachments for their conversations
CREATE POLICY "Users can insert own chat_attachments"
  ON chat_attachments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    conversation_id IN (
      SELECT id FROM conversations WHERE user_id = (
        SELECT id FROM users WHERE external_auth_id = auth.uid()
      )
    )
  );

-- 6. Delete policy for conversations (users can delete their own)
CREATE POLICY "Users can delete own conversations"
  ON conversations
  FOR DELETE
  TO authenticated
  USING (
    user_id = (SELECT id FROM users WHERE external_auth_id = auth.uid())
  );

-- 7. Update policy for conversations (for archive, share, rename)
-- Check if update policy already exists; if not, create it
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'conversations'
      AND policyname = 'Users can update own conversations'
  ) THEN
    CREATE POLICY "Users can update own conversations"
      ON conversations
      FOR UPDATE
      TO authenticated
      USING (
        user_id = (SELECT id FROM users WHERE external_auth_id = auth.uid())
      )
      WITH CHECK (
        user_id = (SELECT id FROM users WHERE external_auth_id = auth.uid())
      );
  END IF;
END
$$;
