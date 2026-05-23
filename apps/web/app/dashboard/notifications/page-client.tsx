'use client';

import * as React from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  IconBell,
  IconCheck,
  IconX,
  IconUpload,
  IconShare,
  IconCreditCard,
  IconSparkles,
  IconSettings,
  IconFilter,
  IconLoader2,
  IconInbox,
  IconChecks,
} from '@tabler/icons-react';
import { cn } from '@workspace/ui/lib/utils';
import { Button } from '@workspace/ui/components/button';
import { Badge } from '@workspace/ui/components/badge';
import { Tabs, TabsList, TabsTrigger } from '@workspace/ui/components/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@workspace/ui/components/dropdown-menu';
import { markAsRead, markAllAsRead, dismissNotification, clearDismissed } from '@/lib/actions/notifications';
import type { Notification } from '@/lib/queries/notifications';
import { useLocale } from '@/components/providers/locale-provider';

interface NotificationsPageClientProps {
  notifications: Notification[];
}

const typeIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  system: IconSettings,
  upload: IconUpload,
  share: IconShare,
  subscription: IconCreditCard,
  ai: IconSparkles,
};

function getTypeLabels(t: (key: string) => string): Record<string, string> {
  return {
    system: t('notifications.types.system'),
    upload: t('notifications.types.upload'),
    share: t('notifications.types.share'),
    subscription: t('notifications.types.subscription'),
    ai: t('notifications.types.ai'),
  };
}

function translateNotificationContent(
  title: string,
  message: string,
  t: (key: string) => string
): { title: string; message: string } {
  const titleLower = title.toLowerCase();
  let translatedTitle = title;
  if (titleLower === 'document processed') translatedTitle = t('notifications.content.documentProcessed');
  else if (titleLower === 'ai analysis complete') translatedTitle = t('notifications.content.aiAnalysisComplete');
  else if (titleLower === 'ai analysis failed') translatedTitle = t('notifications.content.aiAnalysisFailed');

  let translatedMessage = message;

  const detailedMatch = message.match(/^"(.+?)"\s*[—–-]\s*(.+)$/);
  if (detailedMatch?.[1] && detailedMatch[2]) {
    const docTitle = detailedMatch[1];
    const details = detailedMatch[2];
    const labMatch = details.match(/(\d+)\s*lab results?/);
    const medMatch = details.match(/(\d+)\s*medications?/);
    const vitalMatch = details.match(/(\d+)\s*vital signs?/);
    const dxMatch = details.match(/(\d+)\s*diagnos/);
    const reviewMatch = details.match(/(\d+)\s*results?\s*need\s*review/);
    const dupMatch = details.match(/all\s*\d+\s*entities?\s*were\s*duplicates/);
    const dupCountMatch = details.match(/(\d+)\s*duplicates?\s*skipped/);

    const parts: string[] = [];
    if (labMatch) parts.push(`${labMatch[1]} ${t('notifications.content.labResults')}`);
    if (medMatch) parts.push(`${medMatch[1]} ${t('notifications.content.medications')}`);
    if (vitalMatch) parts.push(`${vitalMatch[1]} ${t('notifications.content.vitalSigns')}`);
    if (dxMatch) parts.push(`${dxMatch[1]} ${t('notifications.content.diagnoses')}`);

    if (parts.length > 0) {
      translatedMessage = `"${docTitle}" — ${parts.join(', ')}.`;
      if (reviewMatch) translatedMessage += ` ${reviewMatch[1]} ${t('notifications.content.needReview')}.`;
      if (dupCountMatch) translatedMessage += ` (${dupCountMatch[1]} ${t('notifications.content.duplicatesSkipped')})`;
    } else if (dupMatch) {
      translatedMessage = `"${docTitle}" — ${t('notifications.content.allDuplicates')}.`;
    }
  }

  const extractedMatch = message.match(/^Extracted (\d+) entities from your document\.$/);
  if (extractedMatch?.[1]) {
    translatedMessage = t('notifications.content.extractedEntities').replace('{count}', extractedMatch[1]);
  }

  const failedMatch = message.match(/^Failed to process "(.+)"\..*$/);
  if (failedMatch?.[1]) {
    translatedMessage = t('notifications.content.documentProcessingFailed').replace('{title}', failedMatch[1]);
  }

  return { title: translatedTitle, message: translatedMessage };
}

function formatTimeAgo(dateString: string, locale: string, t: (key: string) => string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return t('notifications.time.justNow');
  if (diffMins < 60) return t('notifications.time.minutesAgo').replace('{count}', String(diffMins));
  if (diffHours < 24) return t('notifications.time.hoursAgo').replace('{count}', String(diffHours));
  if (diffDays < 7) return t('notifications.time.daysAgo').replace('{count}', String(diffDays));
  return date.toLocaleDateString(locale === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', { calendar: 'gregory', month: 'long', day: 'numeric', year: 'numeric' });
}

function getDateGroup(dateString: string, t: (key: string) => string): string {
  const date = new Date(dateString);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 86400000);
  const weekAgo = new Date(today.getTime() - 7 * 86400000);

  if (date >= today) return t('notifications.groups.today');
  if (date >= yesterday) return t('notifications.groups.yesterday');
  if (date >= weekAgo) return t('notifications.groups.thisWeek');
  return t('notifications.groups.earlier');
}

// ─── Notification Row ────────────────────────────────────────────────────────

function NotificationRow({
  notification,
  onMarkAsRead,
  onDismiss,
  locale,
  t,
}: {
  notification: Notification;
  onMarkAsRead: (id: string) => void;
  onDismiss: (id: string) => void;
  locale: string;
  t: (key: string) => string;
}) {
  const Icon = typeIcons[notification.type] ?? IconBell;
  const isUnread = !notification.read_at;
  const { title: displayTitle, message: displayMessage } = translateNotificationContent(
    notification.title, notification.message ?? '', t
  );

  let href: string | null = null;
  if (notification.reference_type && notification.reference_id) {
    switch (notification.reference_type) {
      case 'document': href = `/dashboard/documents/${notification.reference_id}`; break;
      case 'imaging': href = `/dashboard/imaging/${notification.reference_id}`; break;
      case 'share': href = `/dashboard/shares`; break;
      case 'subscription': href = `/dashboard/settings/billing`; break;
    }
  }

  const row = (
    <div
      className={cn(
        "group flex items-center gap-3 px-4 py-3 transition-colors cursor-pointer",
        "hover:bg-muted/50",
        isUnread && "bg-primary/[0.03]"
      )}
    >
      {/* Unread indicator */}
      <div className="w-1.5 shrink-0 self-stretch flex items-center">
        {isUnread && <div className="w-1.5 h-1.5 rounded-full bg-primary" />}
      </div>

      {/* Icon */}
      <div className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
        isUnread ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
      )}>
        <Icon className="h-4 w-4" />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p className={cn("text-sm truncate", isUnread ? "font-medium" : "text-muted-foreground")}>
          {displayTitle}
        </p>
        <p className="text-xs text-muted-foreground truncate mt-0.5">
          {displayMessage}
        </p>
      </div>

      {/* Time */}
      <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0 hidden sm:block" suppressHydrationWarning>
        {formatTimeAgo(notification.created_at, locale, t)}
      </span>

      {/* Actions — visible on hover */}
      <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        {isUnread && (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onMarkAsRead(notification.id); }}
            title={t('notifications.markAsRead')}
          >
            <IconCheck className="h-3.5 w-3.5" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-muted-foreground hover:text-destructive"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDismiss(notification.id); }}
          title={t('notifications.dismiss')}
        >
          <IconX className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block" onClick={() => isUnread && onMarkAsRead(notification.id)}>
        {row}
      </Link>
    );
  }

  return row;
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export function NotificationsPageClient({ notifications }: NotificationsPageClientProps) {
  const { t, locale } = useLocale();
  const typeLabels = getTypeLabels(t);
  const [isLoading, setIsLoading] = React.useState(false);
  const [localNotifications, setLocalNotifications] = React.useState(notifications);
  const [filter, setFilter] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState('all');

  // Reserved
  void clearDismissed;

  const handleMarkAsRead = async (id: string) => {
    setLocalNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n))
    );
    const result = await markAsRead(id);
    if (!result.success) {
      toast.error(t('notifications.markAsReadFailed'));
      setLocalNotifications(notifications);
    }
  };

  const handleDismiss = async (id: string) => {
    setLocalNotifications((prev) => prev.filter((n) => n.id !== id));
    const result = await dismissNotification(id);
    if (result.success) {
      toast.success(t('notifications.dismissed'));
    } else {
      toast.error(t('notifications.dismissFailed'));
      setLocalNotifications(notifications);
    }
  };

  const handleMarkAllAsRead = async () => {
    setIsLoading(true);
    setLocalNotifications((prev) =>
      prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() }))
    );
    const result = await markAllAsRead();
    setIsLoading(false);
    if (result.success) {
      toast.success(t('notifications.allMarkedAsRead'));
    } else {
      toast.error(t('notifications.markAllFailed'));
      setLocalNotifications(notifications);
    }
  };

  const activeNotifications = localNotifications.filter((n) => !n.dismissed_at);
  const unreadNotifications = activeNotifications.filter((n) => !n.read_at);
  const readNotifications = activeNotifications.filter((n) => n.read_at);

  // Apply tab + type filter
  let displayed = activeNotifications;
  if (tab === 'unread') displayed = unreadNotifications;
  else if (tab === 'read') displayed = readNotifications;
  if (filter) displayed = displayed.filter((n) => n.type === filter);

  // Group by date
  const groups = React.useMemo(() => {
    const map = new Map<string, Notification[]>();
    for (const n of displayed) {
      const group = getDateGroup(n.created_at, t);
      const list = map.get(group) ?? [];
      list.push(n);
      map.set(group, list);
    }
    return Array.from(map.entries());
  }, [displayed, t]);

  const typeCounts = activeNotifications.reduce((acc, n) => {
    acc[n.type] = (acc[n.type] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{t('notifications.title')}</h1>
          <p className="text-sm text-muted-foreground">
            {unreadNotifications.length > 0
              ? t('notifications.unreadCount').replace('{count}', String(unreadNotifications.length))
              : t('notifications.allCaughtUp')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <IconFilter className="h-4 w-4 sm:me-2" />
                <span className="hidden sm:inline">{filter && typeLabels[filter] ? typeLabels[filter] : t('notifications.allTypes')}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{t('notifications.filterByType')}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setFilter(null)}>
                {t('notifications.allTypes')}
                <span className="ms-auto text-xs text-muted-foreground">{activeNotifications.length}</span>
              </DropdownMenuItem>
              {Object.entries(typeLabels).map(([type, label]) => (
                <DropdownMenuItem key={type} onClick={() => setFilter(type)}>
                  {label}
                  <span className="ms-auto text-xs text-muted-foreground">{typeCounts[type] || 0}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {unreadNotifications.length > 0 && (
            <Button variant="outline" size="sm" onClick={handleMarkAllAsRead} disabled={isLoading}>
              {isLoading ? <IconLoader2 className="h-4 w-4 sm:me-2 animate-spin" /> : <IconChecks className="h-4 w-4 sm:me-2" />}
              <span className="hidden sm:inline">{t('notifications.markAllRead')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="all">
            {t('notifications.tabs.all')}
            <Badge variant="secondary" className="ms-1.5 h-5 px-1.5 text-[10px]">{activeNotifications.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="unread">
            {t('notifications.tabs.unread')}
            {unreadNotifications.length > 0 && (
              <Badge variant="outline" className="ms-1.5 h-5 px-1.5 text-[10px] border-primary/50 text-primary">{unreadNotifications.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="read">
            {t('notifications.tabs.read')}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Notification List — grouped by date */}
      {displayed.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <IconInbox className="h-12 w-12 mb-4 opacity-50" />
          <h3 className="text-lg font-medium">{t('notifications.noNotifications')}</h3>
          <p className="text-sm mt-1">{t('notifications.allCaughtUp')}</p>
        </div>
      ) : (
        <div className="rounded-lg border overflow-hidden">
          {groups.map(([groupLabel, items]) => (
            <div key={groupLabel}>
              {/* Date group header */}
              <div className="px-4 py-2 bg-muted/50 border-b">
                <span className="text-xs font-medium text-muted-foreground">{groupLabel}</span>
              </div>
              {/* Notification rows */}
              {items.map((notification) => (
                <div key={notification.id} className="border-b last:border-b-0">
                  <NotificationRow
                    notification={notification}
                    onMarkAsRead={handleMarkAsRead}
                    onDismiss={handleDismiss}
                    locale={locale}
                    t={t}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
