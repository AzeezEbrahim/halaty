/**
 * Pricing configuration for subscription tiers.
 * NOTE: Tier limits (profiles, records, storage, etc.) are defined in the database
 * via the get_tier_limits() function. This file only contains pricing/display info.
 *
 * Prices are in SAR (Saudi Riyal).
 */

export const SAR_TO_USD = 3.75;

/** Get the currency label for a given locale */
export function getCurrencyLabel(locale: string): string {
  return locale === "ar" ? "SAR" : "$";
}

/** Convert SAR amount to USD */
export function toUSD(sarAmount: number): number {
  return Math.round(sarAmount / SAR_TO_USD);
}

/** Get display price for a given locale (SAR for Arabic, USD for English) */
export function getDisplayPrice(sarAmount: number, locale: string): number {
  return locale === "ar" ? sarAmount : toUSD(sarAmount);
}

export type SubscriptionTier = "free" | "basic" | "family";

export interface TierPricing {
  monthly: number;
  yearly: number;
}

export interface TierInfo {
  name: string;
  description: string;
  pricing: TierPricing;
  highlighted?: boolean;
}

/**
 * Pricing data for each subscription tier.
 * - Free: 500MB storage, 10 docs, 1 DICOM, no AI chat/voice, 5 AI credits (extraction only)
 * - Basic: 50GB storage, 500 docs, 50 DICOM, 500 OCR, 300 AI credits, voice chat
 * - Family: 200GB storage, 5000 docs, 200 DICOM, 2000 OCR, 1000 AI credits, voice chat, 5 profiles
 *
 * AI credits: Extraction = 3 credits, Chat = 1 credit, Voice = 1 credit/turn
 */
export const TIER_PRICING: Record<SubscriptionTier, TierInfo> = {
  free: {
    name: "Free",
    description: "Perfect for getting started",
    pricing: { monthly: 0, yearly: 0 },
  },
  basic: {
    name: "Basic",
    description: "For individuals with more needs",
    pricing: { monthly: 49, yearly: 348 }, // ~29% yearly discount
    highlighted: true,
  },
  family: {
    name: "Family",
    description: "For families managing health together",
    pricing: { monthly: 99, yearly: 708 }, // ~40% yearly discount
  },
};

/**
 * Format price for display, locale-aware.
 * Arabic → SAR, English → USD (converted).
 */
export function formatPrice(sarAmount: number, period?: "month" | "year", locale: string = "ar"): string {
  if (sarAmount === 0) return locale === "ar" ? "مجاني" : "Free";
  const price = getDisplayPrice(sarAmount, locale);
  const currency = getCurrencyLabel(locale);
  const suffix = period ? `/${period === "month" ? (locale === "ar" ? "شهر" : "mo") : (locale === "ar" ? "سنة" : "yr")}` : "";
  return locale === "ar" ? `${price} ${currency}${suffix}` : `${currency}${price}${suffix}`;
}

/**
 * Get tier display name from tier ID
 */
export function getTierDisplayName(tier: SubscriptionTier): string {
  return TIER_PRICING[tier]?.name ?? "Free";
}
