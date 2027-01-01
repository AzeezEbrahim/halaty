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
  IconLoader2,
  IconInbox,
} from '@tabler/icons-react';
import { cn } from '@workspace/ui/lib/utils';
import { Button } from '@workspace/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@workspace/ui/components/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@workspace/ui/components/tooltip';

import { Separator } from '@workspace/ui/components/separator';
import { isDemoMode } from '@/lib/constants/demo';
import { createBrowserClient } from '@workspace/supabase/client';
import { markAsRead, markAllAsRead, dismissNotification } from '@/lib/actions/notifications';
import { useLocale } from '@/components/providers/locale-provider';
import type { Notification } from '@/lib/queries/notifications';

interface NotificationCenterProps {
  notifications: Notification[];
  unreadCount: number;
  userId: string;
}

const typeIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  system: IconSettings,
  upload: IconUpload,
  share: IconShare,
  subscription: IconCreditCard,
  ai: IconSparkles,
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
  // Title mapping
  const titleMap: Record<string, string> = {
    'Document Processed': t('notifications.content.documentProcessed'),
    'Document processed': t('notifications.content.documentProcessed'),
    'AI Analysis Complete': t('notifications.content.aiAnalysisComplete'),
    'AI Analysis Failed': t('notifications.content.aiAnalysisFailed'),
    'Processing failed': t('notifications.content.processingFailed'),
  };
  const translatedTitle = titleMap[title] ?? title;

  // Message pattern matching
  let translatedMessage = message;

  // Entity type translation map
  const entityTypeMap: Record<string, string> = {
    'lab results': t('notifications.content.labResults'),
    'medications': t('notifications.content.medications'),
    'vital signs': t('notifications.content.vitalSigns'),
    'diagnoses': t('notifications.content.diagnoses'),
  };

  // Pattern: '"Title" — 12 lab results, 3 medications. 2 results need review.'
  const detailedMatch = message.match(/^"(.+)" — (.+?)\.( \d+ results need review\.)?$/);
  if (detailedMatch?.[1] && detailedMatch[2]) {
    const docTitle = detailedMatch[1];
    // Translate each entity segment (e.g. "12 lab results, 3 medications")
    const entityParts = detailedMatch[2].split(', ').map((part) => {
      for (const [en, translated] of Object.entries(entityTypeMap)) {
        if (part.endsWith(en)) {
          const count = part.replace(en, '').trim();
          return `${count} ${translated}`;
        }
      }
      return part;
    });
    translatedMessage = `"${docTitle}" — ${entityParts.join(', ')}.`;

    // Append review suffix if present
    if (detailedMatch[3]) {
      const reviewCount = detailedMatch[3].match(/(\d+)/)?.[1];
      if (reviewCount) {
        translatedMessage += ' ' + t('notifications.content.needsReview').replace('{count}', reviewCount);
      }
    }
  }

  // Pattern: "Extracted N entities from your document." (legacy)
  else if (message.match(/^Extracted (\d+) entities from your document\.$/)) {
    const extractedMatch = message.match(/^Extracted (\d+) entities from your document\.$/);
    if (extractedMatch?.[1]) {
      translatedMessage = t('notifications.content.extractedEntities').replace('{count}', extractedMatch[1]);
    }
  }

  // Pattern: '"Title" has been processed. Found N entities.' (legacy)
  else if (message.match(/^"(.+)" has been processed\. Found (\d+) entities\.$/)) {
    const m = message.match(/^"(.+)" has been processed\. Found (\d+) entities\.$/);
    if (m?.[1] && m[2]) {
      translatedMessage = t('notifications.content.documentProcessedWithEntities')
        .replace('{title}', m[1])
        .replace('{count}', m[2]);
    }
  }

  // Pattern: '"Title" has been processed.'
  else if (message.match(/^"(.+)" has been processed\.$/)) {
    const m = message.match(/^"(.+)" has been processed\.$/);
    if (m?.[1]) {
      translatedMessage = t('notifications.content.documentHasBeenProcessed')
        .replace('{title}', m[1]);
    }
  }

  // Pattern: 'Failed to process "Title".' or 'Failed to process your document.'
  else if (message.match(/^Failed to process/)) {
    const failedMatch = message.match(/^Failed to process "(.+)"\.$/);
    if (failedMatch?.[1]) {
      translatedMessage = t('notifications.content.documentProcessingFailed')
        .replace('{title}', failedMatch[1]);
    } else {
      translatedMessage = t('notifications.content.documentProcessingFailedGeneric');
    }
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
  return date.toLocaleDateString(locale === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', { calendar: 'gregory', month: 'short', day: 'numeric' });
}

function NotificationItem({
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

  const handleClick = () => {
    if (isUnread) {
      onMarkAsRead(notification.id);
    }
  };

  // Build link based on reference_type
  let href = '/dashboard/notifications';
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

  return (
    <div
      className={cn(
        "group flex items-start gap-3 p-3 hover:bg-muted/50 transition-colors",
        isUnread && "bg-primary/5"
      )}
    >
      <div
        className={cn(
          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
          isUnread ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
        )}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <Link href={href} onClick={handleClick} className="block">
          <p className={cn("text-sm font-medium leading-tight", isUnread && "text-foreground")}>
            {displayTitle}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
            {displayMessage}
          </p>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[10px] text-muted-foreground">
              {formatTimeAgo(notification.created_at, locale, t)}
            </span>
            {notification.priority === 'high' && (
              <span className="inline-flex h-4 items-center rounded bg-red-100 px-1.5 text-[10px] font-medium text-red-700 dark:bg-red-900/30 dark:text-red-400">
                {t('notifications.priority.urgent')}
              </span>
            )}
          </div>
        </Link>
      </div>
      <div className="flex items-center gap-1 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
        {isUnread && (
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={() => onMarkAsRead(notification.id)}
            title={t('notifications.center.markAsRead')}
          >
            <IconCheck className="h-3 w-3" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 text-muted-foreground hover:text-destructive"
          onClick={() => onDismiss(notification.id)}
          title={t('notifications.center.dismiss')}
        >
          <IconX className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}

export function NotificationCenter({ notifications, unreadCount, userId }: NotificationCenterProps) {
  const { t, locale } = useLocale();
  const [open, setOpen] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [localNotifications, setLocalNotifications] = React.useState(notifications);
  const [localUnreadCount, setLocalUnreadCount] = React.useState(unreadCount);

  // Sync with props
  React.useEffect(() => {
    setLocalNotifications(notifications);
    setLocalUnreadCount(unreadCount);
  }, [notifications, unreadCount]);

  // Subscribe to realtime notifications
  React.useEffect(() => {
    if (isDemoMode()) return; // nothing changes in the demo
    const supabase = createBrowserClient();

    const channel = supabase
      .channel('notifications-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const newNotification = payload.new as Notification;
          setLocalNotifications((prev) => [newNotification, ...prev]);
          setLocalUnreadCount((prev) => prev + 1);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const handleMarkAsRead = async (id: string) => {
    // Optimistic update
    setLocalNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n))
    );
    setLocalUnreadCount((prev) => Math.max(0, prev - 1));

    const result = await markAsRead(id);
    if (!result.success) {
      toast.error(t('notifications.markAsReadFailed'));
      // Revert optimistic update
      setLocalNotifications(notifications);
      setLocalUnreadCount(unreadCount);
    }
  };

  const handleDismiss = async (id: string) => {
    // Optimistic update
    const notification = localNotifications.find((n) => n.id === id);
    setLocalNotifications((prev) => prev.filter((n) => n.id !== id));
    if (notification && !notification.read_at) {
      setLocalUnreadCount((prev) => Math.max(0, prev - 1));
    }

    const result = await dismissNotification(id);
    if (result.success) {
      toast.success(t('notifications.dismissed'));
    } else {
      toast.error(t('notifications.dismissFailed'));
      // Revert optimistic update
      setLocalNotifications(notifications);
      setLocalUnreadCount(unreadCount);
    }
  };

  const handleMarkAllAsRead = async () => {
    setIsLoading(true);
    // Optimistic update
    setLocalNotifications((prev) =>
      prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() }))
    );
    setLocalUnreadCount(0);

    const result = await markAllAsRead();
    setIsLoading(false);

    if (result.success) {
      toast.success(t('notifications.allMarkedAsRead'));
    } else {
      toast.error(t('notifications.markAllFailed'));
      // Revert optimistic update
      setLocalNotifications(notifications);
      setLocalUnreadCount(unreadCount);
    }
  };

  const displayNotifications = localNotifications.filter((n) => !n.dismissed_at);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip open={open ? false : undefined}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className="relative">
              <IconBell className="h-5 w-5" />
              <span className="sr-only">{t('notifications.center.title')}</span>
              {localUnreadCount > 0 && (
                <span className="absolute -top-0.5 -end-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-medium text-white">
                  {localUnreadCount > 9 ? '9+' : localUnreadCount}
                </span>
              )}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom"><p>{t('notifications.center.title')}</p></TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-[min(320px,calc(100vw-1rem))] p-0" sideOffset={8}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b shrink-0">
          <h3 className="font-semibold">{t('notifications.center.title')}</h3>
          <div className="flex items-center gap-1">
            {localUnreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={handleMarkAllAsRead}
                disabled={isLoading}
              >
                {isLoading ? (
                  <IconLoader2 className="h-3 w-3 animate-spin me-1" />
                ) : (
                  <IconCheck className="h-3 w-3 me-1" />
                )}
                {t('notifications.center.markAllRead')}
              </Button>
            )}
          </div>
        </div>

        {/* Notification List */}
        {displayNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
            <IconInbox className="h-10 w-10 text-muted-foreground mb-2" />
            <p className="text-sm font-medium">{t('notifications.center.allCaughtUp')}</p>
            <p className="text-xs text-muted-foreground">{t('notifications.center.noNew')}</p>
          </div>
        ) : (
          <div className="max-h-[min(380px,60vh)] overflow-y-auto">
            <div className="divide-y">
              {displayNotifications.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onMarkAsRead={handleMarkAsRead}
                  onDismiss={handleDismiss}
                  locale={locale}
                  t={t}
                />
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <Separator className="shrink-0" />
        <div className="p-2 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-center text-xs"
            asChild
            onClick={() => setOpen(false)}
          >
            <Link href="/dashboard/notifications">{t('notifications.center.viewAll')}</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
