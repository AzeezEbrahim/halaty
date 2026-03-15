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
import { Card, CardContent } from '@workspace/ui/components/card';
import { Badge } from '@workspace/ui/components/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@workspace/ui/components/tabs';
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

const priorityColors: Record<string, string> = {
  low: 'bg-muted text-muted-foreground',
  normal: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  high: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
};

/**
 * Translate known notification titles and messages from the database.
 * The AI backend stores these in English; we map them client-side.
 */
function translateNotificationContent(
  title: string,
  message: string,
  t: (key: string) => string
): { title: string; message: string } {
  // Title translation (case-insensitive matching)
  const titleLower = title.toLowerCase();
  let translatedTitle = title;
  if (titleLower === 'document processed') translatedTitle = t('notifications.content.documentProcessed');
  else if (titleLower === 'ai analysis complete') translatedTitle = t('notifications.content.aiAnalysisComplete');
  else if (titleLower === 'ai analysis failed') translatedTitle = t('notifications.content.aiAnalysisFailed');

  // Message translation — match various pipeline output formats
  let translatedMessage = message;

  // Format: "title" — X lab results, Y medications, Z vital signs, W diagnoses.
  const detailedMatch = message.match(/^"(.+?)"\s*[—–-]\s*(.+)$/);
  if (detailedMatch?.[1] && detailedMatch[2]) {
    const docTitle = detailedMatch[1];
    const details = detailedMatch[2];

    // Extract counts from details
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

  // Fallback patterns
  const extractedMatch = message.match(/^Extracted (\d+) entities from your document\.$/);
  if (extractedMatch?.[1]) {
    translatedMessage = t('notifications.content.extractedEntities').replace('{count}', extractedMatch[1]);
  }

  const failedMatch = message.match(/^Failed to process "(.+)"\..*$/);
  if (failedMatch?.[1]) {
    translatedMessage = t('notifications.content.documentProcessingFailed')
      .replace('{title}', failedMatch[1]);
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
  return date.toLocaleDateString(locale === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}


function NotificationRow({
  notification,
  onMarkAsRead,
  onDismiss,
  locale,
  t,
  typeLabels,
}: {
  notification: Notification;
  onMarkAsRead: (id: string) => void;
  onDismiss: (id: string) => void;
  locale: string;
  t: (key: string) => string;
  typeLabels: Record<string, string>;
}) {
  const Icon = typeIcons[notification.type] ?? IconBell;
  const isUnread = !notification.read_at;
  const { title: displayTitle, message: displayMessage } = translateNotificationContent(
    notification.title, notification.message ?? '', t
  );

  // Build link based on reference_type
  let href: string | null = null;
  if (notification.reference_type && notification.reference_id) {
    switch (notification.reference_type) {
      case 'document':
        href = `/dashboard/documents/${notification.reference_id}`;
        break;
      case 'imaging':
        href = `/dashboard/imaging/${notification.reference_id}`;
        break;
      case 'share':
        href = `/dashboard/shares`;
        break;
      case 'subscription':
        href = `/dashboard/settings/billing`;
        break;
    }
  }

  const content = (
    <div className="flex-1 min-w-0">
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
            isUnread ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <p className={cn("text-sm font-medium", isUnread && "text-foreground")}>
              {displayTitle}
            </p>
            {isUnread && (
              <span className="h-2 w-2 rounded-full bg-primary" />
            )}
          </div>
          <p className="text-sm text-muted-foreground line-clamp-2">
            {displayMessage}
          </p>
          <div className="flex items-center gap-3 mt-2">
            <span className="text-xs text-muted-foreground">
              {formatTimeAgo(notification.created_at, locale, t)}
            </span>
            <Badge variant="outline" className="text-[10px] h-5">
              {typeLabels[notification.type] ?? notification.type}
            </Badge>
            {notification.priority !== 'normal' && (
              <Badge className={cn("text-[10px] h-5", priorityColors[notification.priority])}>
                {notification.priority === 'high' ? t('notifications.priority.urgent') : t('notifications.priority.low')}
              </Badge>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={cn(
        "flex items-start gap-4 p-4 border-b last:border-b-0 hover:bg-muted/50 transition-colors",
        isUnread && "bg-primary/5"
      )}
    >
      {href ? (
        <Link href={href} className="flex-1 min-w-0" onClick={() => isUnread && onMarkAsRead(notification.id)}>
          {content}
        </Link>
      ) : (
        content
      )}
      <div className="flex items-center gap-1 shrink-0">
        {isUnread && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => onMarkAsRead(notification.id)}
            title={t('notifications.markAsRead')}
          >
            <IconCheck className="h-4 w-4" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-muted-foreground hover:text-destructive"
          onClick={() => onDismiss(notification.id)}
          title={t('notifications.dismiss')}
        >
          <IconX className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export function NotificationsPageClient({ notifications }: NotificationsPageClientProps) {
  const { t, locale } = useLocale();
  const typeLabels = getTypeLabels(t);
  const [isLoading, setIsLoading] = React.useState(false);
  const [localNotifications, setLocalNotifications] = React.useState(notifications);
  const [filter, setFilter] = React.useState<string | null>(null);

  const handleMarkAsRead = async (id: string) => {
    // Optimistic update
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
    // Optimistic update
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

  // Reserved for future "Clear dismissed" button functionality
  const _handleClearDismissed = async () => {
    setIsLoading(true);
    const result = await clearDismissed();
    setIsLoading(false);

    if (result.success) {
      toast.success(t('notifications.dismissedCleared'));
    } else {
      toast.error(t('notifications.clearDismissedFailed'));
    }
  };

  // Filter notifications
  const activeNotifications = localNotifications.filter((n) => !n.dismissed_at);
  const unreadNotifications = activeNotifications.filter((n) => !n.read_at);
  const readNotifications = activeNotifications.filter((n) => n.read_at);

  const filteredNotifications = filter
    ? activeNotifications.filter((n) => n.type === filter)
    : activeNotifications;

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
            {t('notifications.unreadCount').replace('{count}', String(unreadNotifications.length))}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <IconFilter className="h-4 w-4 me-2" />
                {filter && typeLabels[filter] ? typeLabels[filter] : t('notifications.allTypes')}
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
              {isLoading ? (
                <IconLoader2 className="h-4 w-4 me-2 animate-spin" />
              ) : (
                <IconChecks className="h-4 w-4 me-2" />
              )}
              {t('notifications.markAllRead')}
            </Button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <Tabs defaultValue="all" className="flex-1">
        <TabsList>
          <TabsTrigger value="all">
            {t('notifications.tabs.all')}
            <Badge variant="secondary" className="ms-2 h-5 px-1.5">
              {activeNotifications.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="unread">
            {t('notifications.tabs.unread')}
            {unreadNotifications.length > 0 && (
              <Badge className="ms-2 h-5 px-1.5 bg-primary">
                {unreadNotifications.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="read">
            {t('notifications.tabs.read')}
            <Badge variant="secondary" className="ms-2 h-5 px-1.5">
              {readNotifications.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="mt-4">
          <Card>
            {filteredNotifications.length === 0 ? (
              <CardContent className="flex flex-col items-center justify-center py-12">
                <IconInbox className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium">{t('notifications.noNotifications')}</h3>
                <p className="text-sm text-muted-foreground">
                  {filter && typeLabels[filter] ? t('notifications.noTypeNotifications').replace('{type}', typeLabels[filter].toLowerCase()) : t('notifications.allCaughtUp')}
                </p>
              </CardContent>
            ) : (
              filteredNotifications.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onMarkAsRead={handleMarkAsRead}
                  onDismiss={handleDismiss}
                  locale={locale}
                  t={t}
                  typeLabels={typeLabels}
                />
              ))
            )}
          </Card>
        </TabsContent>

        <TabsContent value="unread" className="mt-4">
          <Card>
            {unreadNotifications.length === 0 ? (
              <CardContent className="flex flex-col items-center justify-center py-12">
                <IconInbox className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium">{t('notifications.noUnread')}</h3>
                <p className="text-sm text-muted-foreground">{t('notifications.allCaughtUp')}</p>
              </CardContent>
            ) : (
              unreadNotifications.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onMarkAsRead={handleMarkAsRead}
                  onDismiss={handleDismiss}
                  locale={locale}
                  t={t}
                  typeLabels={typeLabels}
                />
              ))
            )}
          </Card>
        </TabsContent>

        <TabsContent value="read" className="mt-4">
          <Card>
            {readNotifications.length === 0 ? (
              <CardContent className="flex flex-col items-center justify-center py-12">
                <IconInbox className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium">{t('notifications.noRead')}</h3>
                <p className="text-sm text-muted-foreground">{t('notifications.readWillAppear')}</p>
              </CardContent>
            ) : (
              readNotifications.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onMarkAsRead={handleMarkAsRead}
                  onDismiss={handleDismiss}
                  locale={locale}
                  t={t}
                  typeLabels={typeLabels}
                />
              ))
            )}
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
