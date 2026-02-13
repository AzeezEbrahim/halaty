-- Enable Supabase Realtime on the notifications table.
-- This allows clients to subscribe to INSERT/UPDATE/DELETE events
-- for real-time notification delivery without polling.
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
