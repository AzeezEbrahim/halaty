import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { ChangePlanPageClient } from "./page-client";

export default async function ChangePlanPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { subscription, user } = currentUser;

  return (
    <ChangePlanPageClient
      subscription={subscription}
      userEmail={user?.email}
    />
  );
}
