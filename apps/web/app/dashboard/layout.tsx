import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { AppSidebar } from "@/components/app-sidebar";
import { DashboardHeader } from "@/components/dashboard-header";
import { BreadcrumbNav } from "@/components/breadcrumb-nav";
import { BreadcrumbProvider } from "@/components/breadcrumb-context";
import { DashboardProviders } from "@/components/providers/dashboard-providers";
import { PostHogIdentify } from "@/components/providers/posthog-provider";
import { OverLimitProvider } from "@/components/providers/over-limit-provider";

import {
  SidebarInset,
  SidebarProvider,
} from "@workspace/ui/components/sidebar";
import { getCurrentUser, checkProfileLimit } from "@/lib/queries/user";
import { getProfiles } from "@/lib/queries/profile";
import { getUserSubscription } from "@/lib/queries/subscription";
import { getNotifications, getUnreadNotificationCount } from "@/lib/queries/notifications";
import { getUserUsageSummary } from "@/lib/queries/limits";
import { checkStorageLimit } from "@/lib/queries/limits";
import { deactivateExcessShares, revokeOverlimitShares } from "@/lib/actions/shares";
import { getAvatarUrl } from "@/lib/utils/avatar";
import { isAdmin as checkIsAdmin } from "@/lib/queries/admin";
import { getProfileCompletion } from "@/lib/utils/profile-completion";
import { getOverLimitStatus, isProfileRestricted } from "@/lib/utils/over-limit";
import { DemoBanner } from "@/components/banners/demo-banner";
import { isDemoMode } from "@/lib/constants/demo";
import { UploadToast } from "@/components/upload/upload-toast";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    // Don't redirect on the billing success page — the session may be stale
    // after returning from Whop's external checkout flow
    const headersList = await headers();
    const pathname = headersList.get("x-pathname") ?? "";
    if (pathname.includes("/billing/success")) {
      // Render a minimal layout for the success page without auth data
      return <>{children}</>;
    }
    redirect("/signup");
  }

  const { user, activeProfile } = currentUser;

  // 2FA enforcement — SERVER-SIDE source of truth. The halaty-2fa-pending
  // cookie (checked in middleware) is removable by the client, so it cannot
  // be the security boundary. A user who has 2FA enabled but has not yet
  // passed the email challenge has two_factor_pending = true and is bounced
  // to /2fa here, regardless of any cookie tampering.
  if (user.email_2fa_enabled && user.two_factor_pending) {
    redirect("/2fa");
  }

  // Fetch all profiles, check if user can add more, subscription, notifications, and usage data
  const [profiles, canAddProfile, subscription, notifications, unreadNotificationCount, usageSummary, storageCheck, userIsAdmin] = await Promise.all([
    getProfiles(),
    checkProfileLimit(user.id),
    getUserSubscription(user.id),
    getNotifications({ limit: 10 }),
    getUnreadNotificationCount(),
    getUserUsageSummary(user.external_auth_id),
    checkStorageLimit(user.external_auth_id),
    checkIsAdmin(),
  ]);

  // Compute over-limit status
  const overLimitStatus = usageSummary
    ? getOverLimitStatus(
        usageSummary,
        storageCheck,
        (subscription as Record<string, unknown>)?.downgraded_at as string | null ?? null,
      )
    : null;

  // Check if the active profile is restricted (read-only) due to downgrade
  const activeProfileRestricted = activeProfile && overLimitStatus?.profiles.isOver
    ? isProfileRestricted(
        activeProfile.id,
        profiles.map((p) => ({
          id: p.id,
          relationship: p.relationship,
          created_at: p.created_at,
        })),
        overLimitStatus.profiles.max,
      )
    : false;

  // Proactively deactivate excess shares after grace period
  if (overLimitStatus?.shares.isOver && (subscription as Record<string, unknown>)?.downgraded_at) {
    const grace = new Date((subscription as Record<string, unknown>).downgraded_at as string);
    grace.setDate(grace.getDate() + 30);
    if (new Date() >= grace) {
      await deactivateExcessShares();
    }
  }

  // Proactively revoke shares of over-limit case studies (records-per-cs
  // or extra case studies beyond max_case_studies). Fires on every
  // dashboard load — no grace period — because the per-share viewer gate
  // would catch them anyway and we want the DB tidy. Cheap (one count
  // per case study that backs an active share) and idempotent.
  await revokeOverlimitShares();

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
        <OverLimitProvider
          overLimitStatus={overLimitStatus}
          activeProfileRestricted={activeProfileRestricted}
        >
          <PostHogIdentify
            userId={user.id}
            email={user.email}
            tier={subscription?.tier ?? "free"}
          />
          <SidebarProvider
            defaultOpen={(await cookies()).get("sidebar_state")?.value === "true"}
            style={
              {
                "--sidebar-width": "calc(var(--spacing) * 72)",
                "--header-height": "calc(var(--spacing) * 12)",
              } as React.CSSProperties
            }
            className="!h-screen !min-h-0 overflow-hidden"
          >
            <AppSidebar variant="inset" user={sidebarUser} subscription={subscription} isAdmin={userIsAdmin} />
            <SidebarInset className="overflow-hidden flex flex-col">
              {isDemoMode() && <DemoBanner />}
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
            <UploadToast />
          </SidebarProvider>
        </OverLimitProvider>
      </DashboardProviders>
    </BreadcrumbProvider>
  );
}
