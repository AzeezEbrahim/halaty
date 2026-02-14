import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { DashboardHeader } from "@/components/dashboard-header";
import { BreadcrumbNav } from "@/components/breadcrumb-nav";
import { BreadcrumbProvider } from "@/components/breadcrumb-context";
import { DashboardProviders } from "@/components/providers/dashboard-providers";
import { PostHogIdentify } from "@/components/providers/posthog-provider";
import {
  SidebarInset,
  SidebarProvider,
} from "@workspace/ui/components/sidebar";
import { getCurrentUser, checkProfileLimit } from "@/lib/queries/user";
import { getProfiles } from "@/lib/queries/profile";
import { getUserSubscription } from "@/lib/queries/subscription";
import { getNotifications, getUnreadNotificationCount } from "@/lib/queries/notifications";
import { getAvatarUrl } from "@/lib/utils/avatar";
import { getProfileCompletion } from "@/lib/utils/profile-completion";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    redirect("/signup");
  }

  const { user, activeProfile } = currentUser;

  // Fetch all profiles, check if user can add more, subscription, and notifications
  const [profiles, canAddProfile, subscription, notifications, unreadNotificationCount] = await Promise.all([
    getProfiles(),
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

  const profileCompletion = activeProfile
    ? getProfileCompletion(activeProfile).percentage
    : 0;

  const sidebarUser = {
    name: profileName || emailUsername,
    email: user.email,
    avatar: getAvatarUrl(activeProfile?.avatar_url, activeProfile?.id ?? user.email),
    plan: subscription?.tier ?? 'free',
    profileCompletion,
    avatarColor: activeProfile?.avatar_color || '#3b82f6',
    isFamilyMember: !!activeProfile && activeProfile.relationship !== 'self',
  };

  return (
    <BreadcrumbProvider>
      <DashboardProviders>
        <PostHogIdentify
          userId={user.id}
          email={user.email}
          tier={subscription?.tier ?? "free"}
        />
        <SidebarProvider
          style={
            {
              "--sidebar-width": "calc(var(--spacing) * 72)",
              "--header-height": "calc(var(--spacing) * 12)",
            } as React.CSSProperties
          }
          className="!h-screen !min-h-0 overflow-hidden"
        >
          <AppSidebar variant="inset" user={sidebarUser} />
          <SidebarInset className="overflow-hidden flex flex-col">
            <DashboardHeader
              profiles={profiles}
              activeProfile={activeProfile}
              canAddProfile={canAddProfile}
              notifications={notifications}
              unreadNotificationCount={unreadNotificationCount}
              userId={user.id}
            />
            <BreadcrumbNav />
            <main className="flex-1 overflow-auto">{children}</main>
          </SidebarInset>
        </SidebarProvider>
      </DashboardProviders>
    </BreadcrumbProvider>
  );
}
