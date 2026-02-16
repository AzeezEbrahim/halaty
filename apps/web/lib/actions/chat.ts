'use server';

import { createServerClient } from '@workspace/supabase/server';
import { sendChatMessage, getConversations, getMessages } from '@/lib/ai/client';

interface ChatResult {
  success: boolean;
  error?: string;
  conversationId?: string;
  response?: string;
  sources?: Array<{
    document_id: string;
    document_title: string;
    page: number | null;
    relevance_score: number;
    excerpt: string;
  }>;
  creditsRemaining?: number | null;
}

interface ConversationItem {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

interface MessageItem {
  id: string;
  role: string;
  content: string;
  sources: Array<{
    document_id: string;
    document_title: string;
    page: number | null;
    relevance_score: number;
    excerpt: string;
  }>;
  created_at: string;
}

export async function sendMessage(
  profileId: string,
  message: string,
  conversationId?: string
): Promise<ChatResult> {
  const supabase = await createServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    return { success: false, error: 'Authentication required' };
  }

  try {
    const result = await sendChatMessage(profileId, message, session.access_token, {
      conversationId,
    });

    return {
      success: true,
      conversationId: result.conversation_id,
      response: result.response,
      sources: result.sources,
      creditsRemaining: result.credits_remaining,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send message',
    };
  }
}

export async function getConversationList(
  profileId: string
): Promise<{ success: boolean; conversations?: ConversationItem[]; error?: string }> {
  const supabase = await createServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    return { success: false, error: 'Authentication required' };
  }

  try {
    const conversations = await getConversations(profileId, session.access_token);
    return { success: true, conversations };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to load conversations',
    };
  }
}

export async function getConversationMessages(
  conversationId: string
): Promise<{ success: boolean; messages?: MessageItem[]; error?: string }> {
  const supabase = await createServerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    return { success: false, error: 'Authentication required' };
  }

  try {
    const messages = await getMessages(conversationId, session.access_token);
    return { success: true, messages };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to load messages',
    };
  }
}
