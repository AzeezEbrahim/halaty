import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { BillingPageClient } from "./page-client";

export default async function BillingPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { subscription } = currentUser;

  return <BillingPageClient subscription={subscription} />;
}
