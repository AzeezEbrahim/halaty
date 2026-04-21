import type { Database } from '@workspace/supabase/types';

// =============================================================================
// Enum Types
// =============================================================================

export type NotificationType = Database['public']['Enums']['notification_type'];
export type NotificationPriority = Database['public']['Enums']['notification_priority'];

// =============================================================================
// Notification Types
// =============================================================================

type NotificationsTable = Database['public']['Tables']['notifications'];

/** Full notification row from database */
export type Notification = NotificationsTable['Row'];

/** Fields for inserting a new notification */
export type NotificationInsert = NotificationsTable['Insert'];

/** Fields for updating an existing notification */
export type NotificationUpdate = NotificationsTable['Update'];

/** Notification with display helpers */
export interface NotificationDisplay extends Notification {
  /** Human-readable time ago string */
  timeAgo: string;
  /** Icon name based on type */
  icon: string;
  /** Color based on priority */
  color: 'gray' | 'blue' | 'yellow' | 'red';
  /** Whether notification is unread */
  isUnread: boolean;
}

/** Notifications grouped by read status */
export interface NotificationsGrouped {
  unread: Notification[];
  read: Notification[];
}

/** Notification counts by type */
export interface NotificationCounts {
  total: number;
  unread: number;
  byType: Record<NotificationType, number>;
}

// =============================================================================
// Processing Job Types
// =============================================================================

type ProcessingJobsTable = Database['public']['Tables']['processing_jobs'];

/** Full processing job row from database */
export type ProcessingJob = ProcessingJobsTable['Row'];

/** Fields for inserting a new processing job */
export type ProcessingJobInsert = ProcessingJobsTable['Insert'];

/** Fields for updating an existing processing job */
export type ProcessingJobUpdate = ProcessingJobsTable['Update'];

/** Processing job types */
export const JOB_TYPES = ['ocr', 'ai_summary', 'dicom_parse', 'thumbnail'] as const;
export type JobType = (typeof JOB_TYPES)[number];

/** Processing job status display */
export interface ProcessingJobDisplay extends ProcessingJob {
  /** Human-readable status */
  statusLabel: string;
  /** Estimated time remaining (null if unknown) */
  estimatedTimeRemaining: string | null;
  /** Duration since started (null if not started) */
  duration: string | null;
}

// =============================================================================
// Audit Log Types
// =============================================================================

type AuditLogsTable = Database['public']['Tables']['audit_logs'];

/** Full audit log row from database */
export type AuditLog = AuditLogsTable['Row'];

/** Fields for inserting a new audit log */
export type AuditLogInsert = AuditLogsTable['Insert'];

/** Audit action types */
export const AUDIT_ACTIONS = ['insert', 'update', 'delete'] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Audit log with display helpers */
export interface AuditLogDisplay extends AuditLog {
  /** Human-readable action description */
  actionDescription: string;
  /** Human-readable time */
  timestamp: string;
  /** Changed fields (for update actions) */
  changedFields: string[];
}

/** Audit log filter options */
export interface AuditLogFilters {
  userId?: string;
  entityType?: string;
  entityId?: string;
  action?: AuditAction;
  startDate?: Date;
  endDate?: Date;
}
