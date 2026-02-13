import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { CheckoutSuccessClient } from "./page-client";

export default async function CheckoutSuccessPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { subscription } = currentUser;

  return <CheckoutSuccessClient currentTier={subscription?.tier ?? "free"} />;
}
