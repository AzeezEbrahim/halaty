'use server';

import { randomBytes } from 'crypto';
import { requireVerifiedUser } from '@/lib/auth/require-verified-user';
import { createServerClient } from '@workspace/supabase/server';
import { sendChatMessage } from '@/lib/ai/client';

/** Most recent chats shown in the sidebar. */
const CONVERSATION_LIST_LIMIT = 100;

// ── Types ──────────────────────────────────────────────────────────────

interface ChatSource {
  document_id: string;
  document_title: string;
  page: number | null;
  relevance_score: number;
  excerpt: string;
}

interface ContextReference {
  type: string;
  id: string;
  title: string;
}

interface ChatResult {
  success: boolean;
  error?: string;
  conversationId?: string;
  response?: string;
  sources?: ChatSource[];
  creditsRemaining?: number | null;
}

interface ConversationItem {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
  is_archived?: boolean;
  share_token?: string | null;
}

interface MessageItem {
  id: string;
  role: string;
  content: string;
  sources: ChatSource[];
  created_at: string;
}

// ── Helper ─────────────────────────────────────────────────────────────

async function getAuthenticatedClient() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { supabase: null, token: null, error: 'Authentication required' };
  }

  // Get session for the access token (needed for ai-v3 service calls)
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    return { supabase: null, token: null, error: 'Authentication required' };
  }

  return { supabase, token: session.access_token, error: null };
}

async function getInternalUserId(supabase: ReturnType<Awaited<ReturnType<typeof createServerClient>> extends infer T ? () => T : never> extends never ? never : Awaited<ReturnType<typeof createServerClient>>) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (supabase as any)
    .from('users')
    .select('id')
    .eq('external_auth_id', user.id)
    .single();

  return data?.id as string | null;
}

// ── Chat Actions (existing, enhanced) ──────────────────────────────────

export async function sendMessage(
  profileId: string,
  message: string,
  conversationId?: string,
  contextReferences?: ContextReference[]
): Promise<ChatResult> {
  await requireVerifiedUser();
  const { token, error } = await getAuthenticatedClient();
  if (!token) return { success: false, error: error! };

  try {
    const result = await sendChatMessage(profileId, message, token, {
      conversationId,
      contextReferences,
    });

    return {
      success: true,
      conversationId: result.conversation_id,
      response: result.response,
      sources: result.sources,
      creditsRemaining: result.credits_remaining,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to send message',
    };
  }
}

export async function getConversationList(
  profileId: string
): Promise<{ success: boolean; conversations?: ConversationItem[]; error?: string }> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  // Read from the database, not the AI service, so that past chats also show on
  // installs without that service. RLS limits the rows to the user's own.
  const { data, error } = await supabase
    .from('conversations')
    .select('id, title, created_at, updated_at, is_archived, share_token, chat_messages(count)')
    .eq('profile_id', profileId)
    .order('updated_at', { ascending: false })
    .limit(CONVERSATION_LIST_LIMIT)
    .returns<(Omit<ConversationItem, 'message_count'> & { chat_messages: { count: number }[] })[]>();

  if (error) {
    console.error('[getConversationList]', error);
    return { success: false, error: 'Failed to load conversations' };
  }

  return {
    success: true,
    conversations: data.map(({ chat_messages, ...conversation }) => ({
      ...conversation,
      message_count: chat_messages[0]?.count ?? 0,
    })),
  };
}

export async function getConversationMessages(
  conversationId: string
): Promise<{ success: boolean; messages?: MessageItem[]; error?: string }> {
  await requireVerifiedUser();
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from('chat_messages')
    .select('id, role, content, sources, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .returns<(Omit<MessageItem, 'sources'> & { sources: ChatSource[] | null })[]>();

  if (error) {
    console.error('[getConversationMessages]', error);
    return { success: false, error: 'Failed to load messages' };
  }

  return {
    success: true,
    messages: data.map((message) => ({
      ...message,
      sources: message.sources ?? [],
    })),
  };
}

// ── Conversation Management Actions ────────────────────────────────────

export async function renameConversation(
  conversationId: string,
  newTitle: string
): Promise<{ success: boolean; error?: string }> {
  await requireVerifiedUser();
  const { supabase, error } = await getAuthenticatedClient();
  if (!supabase) return { success: false, error: error! };

  const userId = await getInternalUserId(supabase);
  if (!userId) return { success: false, error: 'User not found' };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('conversations')
    .update({ title: newTitle.slice(0, 200) })
    .eq('id', conversationId)
    .eq('user_id', userId);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  return { success: true };
}

export async function archiveConversation(
  conversationId: string
): Promise<{ success: boolean; error?: string }> {
  await requireVerifiedUser();
  const { supabase, error } = await getAuthenticatedClient();
  if (!supabase) return { success: false, error: error! };

  const userId = await getInternalUserId(supabase);
  if (!userId) return { success: false, error: 'User not found' };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('conversations')
    .update({ is_archived: true })
    .eq('id', conversationId)
    .eq('user_id', userId);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  return { success: true };
}

export async function unarchiveConversation(
  conversationId: string
): Promise<{ success: boolean; error?: string }> {
  await requireVerifiedUser();
  const { supabase, error } = await getAuthenticatedClient();
  if (!supabase) return { success: false, error: error! };

  const userId = await getInternalUserId(supabase);
  if (!userId) return { success: false, error: 'User not found' };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('conversations')
    .update({ is_archived: false })
    .eq('id', conversationId)
    .eq('user_id', userId);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  return { success: true };
}

export async function deleteConversation(
  conversationId: string
): Promise<{ success: boolean; error?: string }> {
  await requireVerifiedUser();
  const { supabase, error } = await getAuthenticatedClient();
  if (!supabase) return { success: false, error: error! };

  const userId = await getInternalUserId(supabase);
  if (!userId) return { success: false, error: 'User not found' };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: deleteError } = await (supabase as any)
    .from('conversations')
    .delete()
    .eq('id', conversationId)
    .eq('user_id', userId);

  if (deleteError) {
    return { success: false, error: deleteError.message };
  }

  return { success: true };
}

export async function shareConversation(
  conversationId: string
): Promise<{ success: boolean; shareToken?: string; error?: string }> {
  await requireVerifiedUser();
  const { supabase, error } = await getAuthenticatedClient();
  if (!supabase) return { success: false, error: error! };

  const userId = await getInternalUserId(supabase);
  if (!userId) return { success: false, error: 'User not found' };

  // Check if already shared
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: existing } = await (supabase as any)
    .from('conversations')
    .select('share_token')
    .eq('id', conversationId)
    .eq('user_id', userId)
    .single();

  if (existing?.share_token) {
    return { success: true, shareToken: existing.share_token };
  }

  // Generate unique token
  const shareToken = randomBytes(16).toString('hex');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('conversations')
    .update({
      share_token: shareToken,
      shared_at: new Date().toISOString(),
    })
    .eq('id', conversationId)
    .eq('user_id', userId);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  return { success: true, shareToken };
}

export async function unshareConversation(
  conversationId: string
): Promise<{ success: boolean; error?: string }> {
  await requireVerifiedUser();
  const { supabase, error } = await getAuthenticatedClient();
  if (!supabase) return { success: false, error: error! };

  const userId = await getInternalUserId(supabase);
  if (!userId) return { success: false, error: 'User not found' };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error: updateError } = await (supabase as any)
    .from('conversations')
    .update({
      share_token: null,
      shared_at: null,
    })
    .eq('id', conversationId)
    .eq('user_id', userId);

  if (updateError) {
    return { success: false, error: updateError.message };
  }

  return { success: true };
}
