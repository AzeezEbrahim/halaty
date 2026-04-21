import type { Database } from '@workspace/supabase/types';

// =============================================================================
// Enum Types
// =============================================================================

export type SubscriptionTier = Database['public']['Enums']['subscription_tier'];
export type SubscriptionStatus = Database['public']['Enums']['subscription_status'];

// =============================================================================
// Subscription Types
// =============================================================================

type SubscriptionsTable = Database['public']['Tables']['subscriptions'];

/** Full subscription row from database */
export type Subscription = SubscriptionsTable['Row'];

/** Fields for inserting a new subscription */
export type SubscriptionInsert = SubscriptionsTable['Insert'];

/** Fields for updating an existing subscription */
export type SubscriptionUpdate = SubscriptionsTable['Update'];

/** Subscription with usage info */
export interface SubscriptionWithUsage extends Subscription {
  usage: StorageUsage;
  profilesUsed: number;
  recordsUsed: number;
  caseStudiesUsed: number;
  sharesUsed: number;
}

/** Subscription limits by tier */
export interface TierLimits {
  tier: SubscriptionTier;
  maxProfiles: number;
  maxRecords: number;
  maxStorageBytes: number;
  maxCaseStudies: number;
  maxShares: number;
  aiCreditsMonthly: number;
}

// =============================================================================
// AI Credits Types
// =============================================================================

type AiCreditsTable = Database['public']['Tables']['ai_credits'];
type AiCreditTransactionsTable = Database['public']['Tables']['ai_credit_transactions'];

/** Full AI credits row from database */
export type AiCredits = AiCreditsTable['Row'];

/** Fields for inserting a new AI credits record */
export type AiCreditsInsert = AiCreditsTable['Insert'];

/** Fields for updating an existing AI credits record */
export type AiCreditsUpdate = AiCreditsTable['Update'];

/** Full AI credit transaction row from database */
export type AiCreditTransaction = AiCreditTransactionsTable['Row'];

/** Fields for inserting a new AI credit transaction */
export type AiCreditTransactionInsert = AiCreditTransactionsTable['Insert'];

/** AI credit operations */
export const AI_OPERATIONS = ['ocr', 'chat', 'summary', 'analysis', 'translation'] as const;
export type AiOperation = (typeof AI_OPERATIONS)[number];

/** AI credits usage summary */
export interface AiCreditsUsage {
  remaining: number;
  monthlyAllocation: number;
  usedThisPeriod: number;
  periodStart: string;
  periodEnd: string;
  recentTransactions: AiCreditTransaction[];
}

// =============================================================================
// Storage Usage Types
// =============================================================================

type StorageUsageTable = Database['public']['Tables']['storage_usage'];

/** Full storage usage row from database */
export type StorageUsage = StorageUsageTable['Row'];

/** Fields for inserting a new storage usage record */
export type StorageUsageInsert = StorageUsageTable['Insert'];

/** Fields for updating an existing storage usage record */
export type StorageUsageUpdate = StorageUsageTable['Update'];

/** Storage usage breakdown for display */
export interface StorageUsageDisplay {
  totalBytes: number;
  maxBytes: number;
  usagePercent: number;
  breakdown: {
    category: 'documents' | 'imaging' | 'avatars' | 'medications' | 'thumbnails';
    bytes: number;
    percent: number;
    label: string;
  }[];
  counts: {
    documents: number;
    imagingStudies: number;
  };
}
