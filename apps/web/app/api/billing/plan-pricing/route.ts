import { NextResponse } from "next/server";
import { getWhop } from "@/lib/whop";
import { getPlanId } from "@/lib/constants/whop";

interface PlanPricing {
  initialPrice: number;
  renewalPrice: number;
  currency: string;
}

// In-memory cache with 5-minute TTL
let cachedPricing: Record<string, PlanPricing> | null = null;
let cacheExpiry = 0;

export async function GET() {
  // Billing is optional. Without it, the UI falls back to its built-in prices.
  if (!process.env.WHOP_API_KEY) return NextResponse.json({});

  const now = Date.now();
  if (cachedPricing && now < cacheExpiry) {
    return NextResponse.json(cachedPricing);
  }

  const whop = getWhop();
  const tiers = ["basic", "family"] as const;
  const cycles = ["monthly", "yearly"] as const;
  const pricing: Record<string, PlanPricing> = {};

  try {
    const planEntries = await Promise.all(
      tiers.flatMap((tier) =>
        cycles.map(async (cycle) => {
          const planId = getPlanId(tier, cycle);
          if (!planId) return null;

          const plan = await whop.plans.retrieve(planId);
          const key = `${tier}_${cycle}`;

          return [
            key,
            {
              initialPrice: plan.initial_price ?? 0,
              renewalPrice: plan.renewal_price ?? 0,
              currency: plan.currency ?? "SAR",
            },
          ] as const;
        })
      )
    );

    for (const entry of planEntries) {
      if (!entry) {
        continue;
      }

      pricing[entry[0]] = entry[1];
    }

    cachedPricing = pricing;
    cacheExpiry = now + 5 * 60 * 1000; // 5 minutes

    return NextResponse.json(pricing);
  } catch (error) {
    console.error("[Billing] Failed to fetch plan pricing:", error);
    return NextResponse.json(
      { error: "Failed to fetch pricing" },
      { status: 500 }
    );
  }
}
