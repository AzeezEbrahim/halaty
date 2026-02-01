/**
 * Notification Queries
 *
 * Server-side and client-side queries for notification data.
 */

import { createServerClient } from '@workspace/supabase/server';
import type { Tables } from '@workspace/supabase/types';

export type Notification = Tables<'notifications'>;

export interface NotificationFilters {
  unreadOnly?: boolean;
  type?: 'system' | 'upload' | 'share' | 'subscription' | 'ai';
  limit?: number;
}

/**
 * Get notifications for the current user with optional filtering.
 */
export async function getNotifications(
  filters?: NotificationFilters
): Promise<Notification[]> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let query = (supabase as any)
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false });

  if (filters?.unreadOnly) {
    query = query.is('read_at', null);
  }

  if (filters?.type) {
    query = query.eq('type', filters.type);
  }

  if (filters?.limit) {
    query = query.limit(filters.limit);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching notifications:', error);
    return [];
  }

  return (data ?? []) as Notification[];
}

/**
 * Get unread notification count for the current user.
 */
export async function getUnreadNotificationCount(): Promise<number> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { count, error } = await (supabase as any)
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .is('read_at', null);

  if (error) {
    console.error('Error fetching unread count:', error);
    return 0;
  }

  return count ?? 0;
}

/**
 * Mark a notification as read.
 */
export async function markNotificationAsRead(notificationId: string): Promise<boolean> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId);

  if (error) {
    console.error('Error marking notification as read:', error);
    return false;
  }

  return true;
}

/**
 * Mark all notifications as read.
 */
export async function markAllNotificationsAsRead(): Promise<boolean> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null);

  if (error) {
    console.error('Error marking all notifications as read:', error);
    return false;
  }

  return true;
}

/**
 * Dismiss a notification (hide it from the list).
 */
export async function dismissNotification(notificationId: string): Promise<boolean> {
  const supabase = await createServerClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any)
    .from('notifications')
    .update({ dismissed_at: new Date().toISOString() })
    .eq('id', notificationId);

  if (error) {
    console.error('Error dismissing notification:', error);
    return false;
  }

  return true;
}
