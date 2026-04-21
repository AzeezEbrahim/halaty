/**
 * Whop Plan ID Mapping
 *
 * Plan IDs are loaded from environment variables so they can differ
 * between sandbox and production without a code change.
 */

import type { SubscriptionTier } from './pricing';

type BillingCycle = 'monthly' | 'yearly';

function readWhopEnv(publicName: string, serverName: string): string {
  return process.env[serverName] ?? process.env[publicName] ?? '';
}

const PLAN_IDS = {
  basic_monthly: readWhopEnv('NEXT_PUBLIC_WHOP_PLAN_BASIC_MONTHLY', 'WHOP_PLAN_BASIC_MONTHLY'),
  basic_yearly: readWhopEnv('NEXT_PUBLIC_WHOP_PLAN_BASIC_YEARLY', 'WHOP_PLAN_BASIC_YEARLY'),
  family_monthly: readWhopEnv('NEXT_PUBLIC_WHOP_PLAN_FAMILY_MONTHLY', 'WHOP_PLAN_FAMILY_MONTHLY'),
  family_yearly: readWhopEnv('NEXT_PUBLIC_WHOP_PLAN_FAMILY_YEARLY', 'WHOP_PLAN_FAMILY_YEARLY'),
} as const;

/** Whop company ID for setup mode checkouts */
export const WHOP_COMPANY_ID =
  process.env.WHOP_COMPANY_ID ??
  process.env.NEXT_PUBLIC_WHOP_COMPANY_ID ??
  '';

/** Reverse lookup: plan ID → tier */
const PLAN_TO_TIER: Record<string, SubscriptionTier> = {
  [PLAN_IDS.basic_monthly]: 'basic',
  [PLAN_IDS.basic_yearly]: 'basic',
  [PLAN_IDS.family_monthly]: 'family',
  [PLAN_IDS.family_yearly]: 'family',
};

/** Reverse lookup: plan ID → billing interval */
const PLAN_TO_INTERVAL: Record<string, BillingCycle> = {
  [PLAN_IDS.basic_monthly]: 'monthly',
  [PLAN_IDS.basic_yearly]: 'yearly',
  [PLAN_IDS.family_monthly]: 'monthly',
  [PLAN_IDS.family_yearly]: 'yearly',
};

/** Get the Whop plan ID for a given tier and billing cycle */
export function getPlanId(tier: SubscriptionTier, cycle: BillingCycle): string | null {
  const key = `${tier}_${cycle}` as keyof typeof PLAN_IDS;
  return PLAN_IDS[key] || null;
}

/** Get the subscription tier from a Whop plan ID */
export function getTierFromPlanId(planId: string): SubscriptionTier | null {
  return PLAN_TO_TIER[planId] ?? null;
}

/** Get the billing interval from a Whop plan ID */
export function getBillingIntervalFromPlanId(planId: string): BillingCycle | null {
  return PLAN_TO_INTERVAL[planId] ?? null;
}
