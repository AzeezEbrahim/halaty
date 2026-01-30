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

/** Default tier limits */
export const TIER_LIMITS: Record<SubscriptionTier, TierLimits> = {
  free: {
    tier: 'free',
    maxProfiles: 1,
    maxRecords: 10,
    maxStorageBytes: 100 * 1024 * 1024, // 100MB
    maxCaseStudies: 1,
    maxShares: 1,
    aiCreditsMonthly: 5,
  },
  basic: {
    tier: 'basic',
    maxProfiles: 1,
    maxRecords: 100,
    maxStorageBytes: 10 * 1024 * 1024 * 1024, // 10GB
    maxCaseStudies: 10,
    maxShares: 10,
    aiCreditsMonthly: 50,
  },
  premium: {
    tier: 'premium',
    maxProfiles: 3,
    maxRecords: 500,
    maxStorageBytes: 50 * 1024 * 1024 * 1024, // 50GB
    maxCaseStudies: 50,
    maxShares: 50,
    aiCreditsMonthly: 200,
  },
  family: {
    tier: 'family',
    maxProfiles: 6,
    maxRecords: 1000,
    maxStorageBytes: 100 * 1024 * 1024 * 1024, // 100GB
    maxCaseStudies: 100,
    maxShares: 100,
    aiCreditsMonthly: 500,
  },
};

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
export const AI_OPERATIONS = ['ocr', 'summary', 'analysis', 'translation'] as const;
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
