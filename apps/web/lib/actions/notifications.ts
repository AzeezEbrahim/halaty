'use server';

import { revalidatePath } from 'next/cache';
import { createServerClient, createAdminClient } from '@workspace/supabase/server';

export type NotificationType = 'system' | 'upload' | 'share' | 'subscription' | 'ai';
export type NotificationPriority = 'low' | 'normal' | 'high';

interface CreateNotificationParams {
  type: NotificationType;
  title: string;
  message: string;
  priority?: NotificationPriority;
  referenceType?: 'document' | 'imaging' | 'medication' | 'settings' | 'share' | 'subscription';
  referenceId?: string;
  /** Internal users.id (optional). If not provided, we infer from auth session. */
  userId?: string;
}

/**
 * Create a new notification.
 */
export async function createNotification(
  params: CreateNotificationParams
): Promise<{ success: boolean; error?: string; id?: string }> {
  try {
    const adminClient = await createAdminClient();
    let internalUserId = params.userId;

    if (!internalUserId) {
      const supabase = await createServerClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        return { success: false, error: 'Not authenticated' };
      }

      // Resolve internal users.id from auth uid
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: userRow, error: userError } = await (adminClient as any)
        .from('users')
        .select('id')
        .eq('external_auth_id', user.id)
        .single();

      if (userError || !userRow) {
        return { success: false, error: 'User record not found' };
      }

      internalUserId = userRow.id as string;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (adminClient as any)
      .from('notifications')
      .insert({
        user_id: internalUserId,
        type: params.type,
        priority: params.priority ?? 'normal',
        title: params.title,
        message: params.message,
        reference_type: params.referenceType || null,
        reference_id: params.referenceId || null,
      })
      .select('id')
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath('/dashboard');
    return { success: true, id: data.id };
  } catch (error) {
    console.error('Error creating notification:', error);
    return { success: false, error: 'Failed to create notification' };
  }
}

/**
 * Get the current user's internal ID from auth session.
 */
async function getCurrentUserId(supabase: Awaited<ReturnType<typeof createServerClient>>): Promise<string | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: userId } = await (supabase.rpc as any)('get_current_user_id');
  return userId ?? null;
}

/**
 * Mark a notification as read.
 */
export async function markAsRead(notificationId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createServerClient();
    const userId = await getCurrentUserId(supabase);
    if (!userId) return { success: false, error: 'Not authenticated' };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', notificationId)
      .eq('user_id', userId);

    if (error) {
      return { success: false, error: 'Failed to mark notification as read' };
    }

    revalidatePath('/dashboard');
    return { success: true };
  } catch (error) {
    console.error('Error marking notification as read:', error);
    return { success: false, error: 'Failed to mark notification as read' };
  }
}

/**
 * Mark all notifications as read.
 */
export async function markAllAsRead(): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createServerClient();
    const userId = await getCurrentUserId(supabase);
    if (!userId) return { success: false, error: 'Not authenticated' };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .is('read_at', null);

    if (error) {
      return { success: false, error: 'Failed to mark all notifications as read' };
    }

    revalidatePath('/dashboard');
    return { success: true };
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
    return { success: false, error: 'Failed to mark all notifications as read' };
  }
}

/**
 * Dismiss a notification.
 */
export async function dismissNotification(notificationId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createServerClient();
    const userId = await getCurrentUserId(supabase);
    if (!userId) return { success: false, error: 'Not authenticated' };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('notifications')
      .update({ dismissed_at: new Date().toISOString() })
      .eq('id', notificationId)
      .eq('user_id', userId);

    if (error) {
      return { success: false, error: 'Failed to dismiss notification' };
    }

    revalidatePath('/dashboard');
    return { success: true };
  } catch (error) {
    console.error('Error dismissing notification:', error);
    return { success: false, error: 'Failed to dismiss notification' };
  }
}

/**
 * Clear all dismissed notifications permanently.
 */
export async function clearDismissed(): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createServerClient();
    const userId = await getCurrentUserId(supabase);
    if (!userId) return { success: false, error: 'Not authenticated' };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('notifications')
      .delete()
      .eq('user_id', userId)
      .not('dismissed_at', 'is', null);

    if (error) {
      return { success: false, error: 'Failed to clear dismissed notifications' };
    }

    revalidatePath('/dashboard');
    return { success: true };
  } catch (error) {
    console.error('Error clearing dismissed notifications:', error);
    return { success: false, error: 'Failed to clear dismissed notifications' };
  }
}
