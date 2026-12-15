'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { useNotificationText } from '@/i18n/notifications';
import { getNotificationIcon, getNotificationColor } from '@/lib/notification-icons';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui';

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  read: boolean;
  createdAt: Date | string;
  actionUrl?: string;
}

interface NotificationCardProps {
  notification: Notification;
  onClick?: (notification: Notification) => void;
  onMarkRead?: (notificationId: string, read: boolean) => Promise<void>;
  compact?: boolean;
  onConfirm?: (notificationId: string) => Promise<void>;
  onDispute?: (notificationId: string) => Promise<void>;
}

export function NotificationCard({
  notification,
  onClick,
  onMarkRead,
  compact = false,
  onConfirm,
  onDispute,
}: NotificationCardProps) {
  const copyText = useTranslations();

  const display = useNotificationText()(notification);
  const Icon = getNotificationIcon(notification.type);
  const iconColor = getNotificationColor(notification.type);

  const handleClick = () => {
    if (onClick) {
      onClick(notification);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleClick();
    }
  };

  const handleMarkReadToggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onMarkRead) {
      await onMarkRead(notification.id, !notification.read);
    }
  };

  const actionUrl = (notification.data?.actionUrl || notification.actionUrl) as string | undefined;
  const canConfirm = !!onConfirm;
  const canDispute = !!onDispute;

  const doConfirm = useCallback(async () => {
    if (onConfirm) {
      await onConfirm(notification.id);
    }
  }, [onConfirm, notification.id]);

  const doDispute = useCallback(async () => {
    if (onDispute) {
      await onDispute(notification.id);
    }
  }, [onDispute, notification.id]);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${notification.read ? '' : 'Unread '}notification: ${display.title}`}
      className={cn(
        'group relative flex w-full cursor-pointer gap-3 border-b border-border/70 px-4 text-left transition-colors last:border-b-0',
        compact ? 'py-3' : 'py-3.5',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50',
        notification.read
          ? 'bg-popover hover:bg-muted/40'
          : 'bg-primary/[0.04] hover:bg-primary/[0.08]'
      )}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
    >
      <div
        className={cn(
          'mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl',
          notification.read ? 'bg-muted text-muted-foreground' : 'bg-primary/10',
        )}
        aria-hidden="true"
      >
        <Icon className={cn('size-5', notification.read ? 'text-muted-foreground' : iconColor)} strokeWidth={1.8} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h4
            className={cn(
              'min-w-0 truncate text-sm leading-5',
              notification.read ? 'font-medium text-foreground' : 'font-semibold text-foreground'
            )}
          >
            {display.title}
          </h4>
          {!notification.read && (
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label={copyText('dashboard.unread')} />
          )}
        </div>

        <p
          className={cn(
            'mt-1 line-clamp-2 text-sm leading-5',
            notification.read ? 'text-muted-foreground' : 'text-foreground/80'
          )}
        >
          {display.body}
        </p>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            {display.when}
          </span>

          {(canConfirm || canDispute) && (
            <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
              {canConfirm && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={(e) => { e.stopPropagation(); doConfirm(); }}
                  className="h-8 text-xs text-primary border-primary/20 bg-primary/10 hover:bg-primary/20"
                >
                  Confirm payment
                </Button>
              )}
              {canDispute && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={(e) => { e.stopPropagation(); doDispute(); }}
                  className="h-8 text-xs text-red-600 border-red-400/30 bg-red-400/10 hover:bg-red-400/20 dark:text-red-300"
                >
                  Dispute
                </Button>
              )}
            </div>
          )}

          {onMarkRead && (
            <Button
              size="sm"
              variant="ghost"
              onClick={handleMarkReadToggle}
              className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              {notification.read ? 'Mark unread' : copyText('account.markRead')}
            </Button>
          )}

          {actionUrl && (
            <Button
              size="sm"
              variant="link"
              onClick={(e) => {
                e.stopPropagation();
                window.location.href = actionUrl;
              }}
              className="h-8 px-0 text-xs text-primary"
            >
              View details →
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
