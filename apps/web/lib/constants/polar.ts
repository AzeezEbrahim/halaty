/**
 * Polar.sh Product ID Mapping
 *
 * Product IDs are loaded from environment variables so they can differ
 * between sandbox and production without a code change.
 */

import type { SubscriptionTier } from './pricing';

type BillingCycle = 'monthly' | 'yearly';

const PRODUCT_IDS = {
  basic_monthly: process.env.POLAR_PRODUCT_BASIC_MONTHLY ?? '',
  basic_yearly: process.env.POLAR_PRODUCT_BASIC_YEARLY ?? '',
  family_monthly: process.env.POLAR_PRODUCT_FAMILY_MONTHLY ?? '',
  family_yearly: process.env.POLAR_PRODUCT_FAMILY_YEARLY ?? '',
} as const;

/** Reverse lookup: product ID → tier */
const PRODUCT_TO_TIER: Record<string, SubscriptionTier> = {
  [PRODUCT_IDS.basic_monthly]: 'basic',
  [PRODUCT_IDS.basic_yearly]: 'basic',
  [PRODUCT_IDS.family_monthly]: 'family',
  [PRODUCT_IDS.family_yearly]: 'family',
};

/** Get the Polar product ID for a given tier and billing cycle */
export function getProductId(tier: SubscriptionTier, cycle: BillingCycle): string | null {
  const key = `${tier}_${cycle}` as keyof typeof PRODUCT_IDS;
  return PRODUCT_IDS[key] ?? null;
}

/** Get the subscription tier from a Polar product ID */
export function getTierFromProductId(productId: string): SubscriptionTier | null {
  return PRODUCT_TO_TIER[productId] ?? null;
}

/** Polar server environment */
export const POLAR_SERVER: 'production' | 'sandbox' =
  process.env.NODE_ENV === 'production' ? 'production' : 'sandbox';
