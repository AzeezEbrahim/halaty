import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/queries/user";
import { getNotifications } from "@/lib/queries/notifications";
import { NotificationsPageClient } from "./page-client";

export default async function NotificationsPage() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const notifications = await getNotifications();

  return <NotificationsPageClient notifications={notifications} />;
}
