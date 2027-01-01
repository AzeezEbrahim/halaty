import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { isDemoMode } from "@/lib/constants/demo";
import { getCurrentUser } from "@/lib/queries/user";
import { DemoLogin } from "./page-client";

export const metadata: Metadata = {
  title: "Live demo",
  description: "Look around Halaty with sample health records. No account needed.",
};

// The flag and the demo login are read on each request, not at build time.
export const dynamic = "force-dynamic";

export default async function DemoPage() {
  const email = process.env.DEMO_USER_EMAIL;
  const password = process.env.DEMO_USER_PASSWORD;
  if (!isDemoMode() || !email || !password) notFound();

  if (await getCurrentUser()) redirect("/dashboard");

  // This login is public on purpose. It opens one account with made-up data in
  // a database that refuses changes.
  return <DemoLogin email={email} password={password} />;
}
