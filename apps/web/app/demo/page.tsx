import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DEMO_EMAIL } from "@workspace/supabase/demo";
import { isDemoMode } from "@/lib/constants/demo";
import { getCurrentUser } from "@/lib/queries/user";
import { DemoLogin } from "./page-client";

export const metadata: Metadata = {
  title: "Live demo",
  description: "Look around Halaty with sample health records. No account needed.",
};

export default async function DemoPage() {
  if (!isDemoMode()) notFound();

  if (await getCurrentUser()) redirect("/dashboard");

  return <DemoLogin email={DEMO_EMAIL} />;
}
