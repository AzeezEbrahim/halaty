"use client";

import useSWR from "swr";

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

  const getPrice = (
    tier: "basic" | "family",
    cycle: "monthly" | "yearly"
  ): PlanPricing | null => {
    if (!data) return null;
    return data[`${tier}_${cycle}`] ?? null;
  };

  return {
    pricing: data,
    getPrice,
    isLoading,
    error,
  };
}