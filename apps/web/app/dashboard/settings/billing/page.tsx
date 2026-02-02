import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getUserSubscription } from "@/lib/queries/subscription";
import { BillingPageClient } from "./page-client";

export default async function BillingPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { user, subscription } = currentUser;

  // In a real app, you'd fetch payment methods and invoices from Polar
  // For now, we pass the subscription and mock the rest on the client

  return (
    <BillingPageClient
      subscription={subscription}
      userId={user.id}
    />
  );
}
