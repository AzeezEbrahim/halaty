/**
 * Notification helpers (internal — NOT server actions).
 *
 * This module deliberately has NO 'use server' directive, so its exports are
 * plain server-side functions, NOT callable Server Actions. insertNotification
 * / createNotificationForUser write to ANY user's feed via the service-role
 * client with no caller auth, so they must never be directly reachable by a
 * client POST (which is what 'use server' + export would create). Only trusted
 * server code (webhooks, the processing pipeline, the createNotification
 * action) may import these.
 */
import "server-only";
import { createAdminClient } from "@workspace/supabase/server";

export type NotificationType = "system" | "upload" | "share" | "subscription" | "ai";
export type NotificationPriority = "low" | "normal" | "high";

export interface CreateNotificationParams {
  type: NotificationType;
  title: string;
  message: string;
  priority?: NotificationPriority;
  referenceType?: "document" | "imaging" | "medication" | "settings" | "share" | "subscription";
  referenceId?: string;
}

/**
 * Insert a notification for a known internal userId (service-role client).
 */
export async function insertNotification(
  userId: string,
  params: CreateNotificationParams
): Promise<{ success: boolean; error?: string; id?: string }> {
  const adminClient = await createAdminClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (adminClient as any)
    .from("notifications")
    .insert({
      user_id: userId,
      type: params.type,
      priority: params.priority ?? "normal",
      title: params.title,
      message: params.message,
      reference_type: params.referenceType || null,
      reference_id: params.referenceId || null,
    })
    .select("id")
    .single();

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true, id: data.id };
}

/**
 * Create a notification for a specific user. Internal server-side use only
 * (webhooks, pipeline). NOT a server action — see module header.
 */
export async function createNotificationForUser(
  userId: string,
  params: CreateNotificationParams
): Promise<{ success: boolean; error?: string; id?: string }> {
  return insertNotification(userId, params);
}
