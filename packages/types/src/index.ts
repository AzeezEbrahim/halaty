/**
 * @workspace/types
 *
 * Centralized TypeScript types and domain models for Halaty.
 *
 * Usage:
 * ```ts
 * // Import specific types
 * import type { User, UserInsert, UserWithActiveProfile } from '@workspace/types';
 * import type { Profile, ProfileWithStats } from '@workspace/types';
 * import type { Document, ImagingStudy, LabResult } from '@workspace/types';
 *
 * // Import enums
 * import { BLOOD_TYPES, VITAL_TYPES } from '@workspace/types';
 *
 * // Import validation schemas
 * import { userSchema, profileSchema } from '@workspace/types/schemas';
 * ```
 */

// User types
export type {
  User,
  UserInsert,
  UserUpdate,
  UserStatus,
  AppLanguage,
  AppTheme,
  UserWithActiveProfile,
  UserPreferences,
  UserStatusChange,
} from './user.js';

// Profile types
export type {
  Profile,
  ProfileInsert,
  ProfileUpdate,
  ProfileType,
  Gender,
  Relationship,
  ProfileWithStats,
  ProfileSummary,
  ProfileMedicalInfo,
  BloodType,
} from './profile.js';
export { BLOOD_TYPES } from './profile.js';

// Record types (documents, imaging, lab results, vital signs)
export type {
  Document,
  DocumentInsert,
  DocumentUpdate,
  DocumentWithExtractedData,
  DocumentSummary,
  RecordType,
  DocumentFormat,
  ProcessingStatus,
  ImagingStudy,
  ImagingStudyInsert,
  ImagingStudyUpdate,
  ImagingSeries,
  ImagingSeriesInsert,
  ImagingInstance,
  ImagingInstanceInsert,
  ImagingStudyWithSeries,
  ImagingStudySummary,
  ImagingModality,
  LabResult,
  LabResultInsert,
  LabResultUpdate,
  LabResultWithStatus,
  LabResultTrend,
  VitalSign,
  VitalSignInsert,
  VitalSignUpdate,
  VitalType,
  VitalSignDisplay,
} from './records.js';
export { VITAL_TYPES } from './records.js';

// Case study and share types
export type {
  CaseStudy,
  CaseStudyInsert,
  CaseStudyUpdate,
  CaseStudyItem,
  CaseStudyItemInsert,
  CaseStudyItemUpdate,
  CaseStudyWithItems,
  CaseStudyItemResolved,
  CaseStudySummary,
  CaseStudyWizardData,
  ShareStatus,
  Share,
  ShareInsert,
  ShareUpdate,
  ShareAccessLog,
  ShareAccessLogInsert,
  ShareWithStats,
  ShareLink,
  ShareCreateOptions,
  ShareAccessResult,
} from './case-study.js';

// Medication types
export type {
  Medication,
  MedicationInsert,
  MedicationUpdate,
  MedicationWithStatus,
  MedicationSummary,
  MedicationsGrouped,
  MedicationFrequency,
  DosageUnit,
  MedicationReminder,
} from './medication.js';
export { MEDICATION_FREQUENCIES, DOSAGE_UNITS } from './medication.js';

// Voice note types
export type {
  VoiceNote,
  VoiceNoteInsert,
  VoiceNoteUpdate,
} from './voice-note.js';

// Subscription and billing types
export type {
  Subscription,
  SubscriptionInsert,
  SubscriptionUpdate,
  SubscriptionTier,
  SubscriptionStatus,
  SubscriptionWithUsage,
  TierLimits,
  AiCredits,
  AiCreditsInsert,
  AiCreditsUpdate,
  AiCreditTransaction,
  AiCreditTransactionInsert,
  AiOperation,
  AiCreditsUsage,
  StorageUsage,
  StorageUsageInsert,
  StorageUsageUpdate,
  StorageUsageDisplay,
} from './subscription.js';
export { AI_OPERATIONS } from './subscription.js';

// Notification, job, and audit types
export type {
  Notification,
  NotificationInsert,
  NotificationUpdate,
  NotificationType,
  NotificationPriority,
  NotificationDisplay,
  NotificationsGrouped,
  NotificationCounts,
  ProcessingJob,
  ProcessingJobInsert,
  ProcessingJobUpdate,
  JobType,
  ProcessingJobDisplay,
  AuditLog,
  AuditLogInsert,
  AuditAction,
  AuditLogDisplay,
  AuditLogFilters,
} from './notification.js';
export { JOB_TYPES, AUDIT_ACTIONS } from './notification.js';
