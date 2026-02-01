import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { DashboardHeader } from "@/components/dashboard-header";
import { BreadcrumbNav } from "@/components/breadcrumb-nav";
import { BreadcrumbProvider } from "@/components/breadcrumb-context";
import {
  SidebarInset,
  SidebarProvider,
} from "@workspace/ui/components/sidebar";
import { getCurrentUser, checkProfileLimit } from "@/lib/queries/user";
import { getProfiles } from "@/lib/queries/profile";
import { getUserSubscription } from "@/lib/queries/subscription";
import { getNotifications, getUnreadNotificationCount } from "@/lib/queries/notifications";
import { getAvatarUrl } from "@/lib/utils/avatar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/login");
  }

  const { user, activeProfile } = currentUser;

  // Fetch all profiles, check if user can add more, subscription, and notifications
  const [profiles, canAddProfile, subscription, notifications, unreadNotificationCount] = await Promise.all([
    getProfiles(user.id),
    checkProfileLimit(user.id),
    getUserSubscription(user.id),
    getNotifications({ limit: 10 }),
    getUnreadNotificationCount(),
  ]);

  // Build user data for sidebar
  const profileName = activeProfile
    ? `${activeProfile.first_name}${activeProfile.last_name ? ` ${activeProfile.last_name}` : ""}`.trim()
    : null;

  const emailUsername = user.email.split("@")[0] ?? "User";

  const sidebarUser = {
    name: profileName || emailUsername,
    email: user.email,
    avatar: getAvatarUrl(activeProfile?.avatar_url, activeProfile?.id ?? user.email),
    plan: subscription?.tier ?? 'free',
  };

  return (
    <BreadcrumbProvider>
      <SidebarProvider
        style={
          {
            "--sidebar-width": "calc(var(--spacing) * 72)",
            "--header-height": "calc(var(--spacing) * 12)",
          } as React.CSSProperties
        }
      >
        <AppSidebar variant="inset" user={sidebarUser} />
        <SidebarInset className="max-h-screen overflow-auto">
          <DashboardHeader
            profiles={profiles}
            activeProfile={activeProfile}
            canAddProfile={canAddProfile}
            notifications={notifications}
            unreadNotificationCount={unreadNotificationCount}
          />
          <BreadcrumbNav />
          <main className="flex flex-1 flex-col">{children}</main>
        </SidebarInset>
      </SidebarProvider>
    </BreadcrumbProvider>
  );
}
