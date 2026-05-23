"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { createAdminClient } from "@workspace/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";

const waitlistSchema = z.object({
  email: z.string().email("Invalid email address"),
  locale: z.string().max(8).optional(),
});

interface WaitlistResult {
  success: boolean;
  error?: string;
}

export async function joinWaitlist(formData: FormData): Promise<WaitlistResult> {
  // Rate limit by IP — 5 submissions per 15 minutes
  const headersList = await headers();
  const ip = headersList.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const { allowed } = checkRateLimit(`waitlist:${ip}`, { max: 5, windowSec: 900 });
  if (!allowed) {
    return { success: false, error: "Too many submissions. Please try again later." };
  }

  const parsed = waitlistSchema.safeParse({
    email: formData.get("email"),
    locale: formData.get("locale") ?? undefined,
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.errors[0]?.message || "Invalid input" };
  }

  const email = parsed.data.email.trim().toLowerCase();
  const locale = parsed.data.locale ?? null;

  const supabase = await createAdminClient();
  // Insert; silently treat duplicate emails as success (idempotent join).
  const { error } = await supabase
    .from("waitlist")
    .upsert({ email, locale }, { onConflict: "email", ignoreDuplicates: true });

  if (error) {
    console.error("[Waitlist] insert failed:", error.message);
    return { success: false, error: "Something went wrong. Please try again." };
  }

  return { success: true };
}
