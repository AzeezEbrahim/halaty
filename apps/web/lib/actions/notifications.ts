'use server';

import { revalidatePath } from 'next/cache';
import { createServerClient } from '@workspace/supabase/server';

export type NotificationType = 'system' | 'upload' | 'share' | 'subscription' | 'ai';

interface CreateNotificationParams {
  type: NotificationType;
  title: string;
  body: string;
  referenceType?: 'document' | 'imaging' | 'medication' | 'settings';
  referenceId?: string;
}

/**
 * Create a new notification.
 */
export async function createNotification(params: CreateNotificationParams): Promise<{ success: boolean; error?: string; id?: string }> {
  try {
    const supabase = await createServerClient();

    // Get current user
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: 'Not authenticated' };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any)
      .from('notifications')
      .insert({
        user_id: user.id,
        type: params.type,
        title: params.title,
        body: params.body,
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
 * Mark a notification as read.
 */
export async function markAsRead(notificationId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createServerClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', notificationId);

    if (error) {
      return { success: false, error: error.message };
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

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .is('read_at', null);

    if (error) {
      return { success: false, error: error.message };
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

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('notifications')
      .update({ dismissed_at: new Date().toISOString() })
      .eq('id', notificationId);

    if (error) {
      return { success: false, error: error.message };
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

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('notifications')
      .delete()
      .not('dismissed_at', 'is', null);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath('/dashboard');
    return { success: true };
  } catch (error) {
    console.error('Error clearing dismissed notifications:', error);
    return { success: false, error: 'Failed to clear dismissed notifications' };
  }
}
