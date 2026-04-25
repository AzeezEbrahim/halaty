"use client";

import useSWR from "swr";
import { SAR_TO_USD } from "@/lib/constants/pricing";

interface PlanPricing {
  initialPrice: number;
  renewalPrice: number;
  currency: string;
}

interface PlanPricingResponse {
  [key: string]: PlanPricing;
}

const fetcher = async (url: string): Promise<PlanPricingResponse> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch pricing");
  return res.json();
};

/**
 * Coerce a Whop price into SAR. Whop plans can be configured in any
 * currency the merchant chooses — ours are currently USD — but the rest
 * of the app treats SAR as the canonical pricing unit (PricingSection,
 * fmtPrice, getDisplayPrice all expect SAR in, then convert per-locale).
 * Doing the conversion here means callers don't have to think about it.
 */
function toSar(amount: number, currency: string | undefined | null): number {
  const c = (currency || "").toLowerCase();
  if (c === "usd") return Math.round(amount * SAR_TO_USD);
  // sar, "" (unknown), or anything else → assume SAR. Round so 49.99 → 50,
  // matching how the rest of the UI displays whole-riyal amounts.
  return Math.round(amount);
}

export function usePlanPricing() {
  const { data, error, isLoading } = useSWR<PlanPricingResponse>(
    "/api/billing/plan-pricing",
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      dedupingInterval: 5 * 60 * 1000, // 5 minutes
    }
  );

  /**
   * Returns Whop pricing normalized to SAR. Returns null when the API
   * hasn't responded yet or doesn't have this tier/cycle — callers
   * should fall back to TIER_PRICING constants.
   */
  const getPrice = (
    tier: "basic" | "family",
    cycle: "monthly" | "yearly",
  ): PlanPricing | null => {
    if (!data) return null;
    const raw = data[`${tier}_${cycle}`];
    if (!raw) return null;
    return {
      initialPrice: toSar(raw.initialPrice, raw.currency),
      renewalPrice: toSar(raw.renewalPrice, raw.currency),
      currency: "SAR",
    };
  };

  return {
    pricing: data,
    getPrice,
    isLoading,
    error,
  };
}
