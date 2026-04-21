import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { BillingPageClient } from "./page-client";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { user, subscription } = currentUser;
  const params = await searchParams;
  const checkoutError = typeof params.error === "string" ? params.error : undefined;
  const openPlanModal = params.openPlanModal === "true";

  return <BillingPageClient subscription={subscription} userEmail={user.email} checkoutError={checkoutError} openPlanModal={openPlanModal} />;
}
