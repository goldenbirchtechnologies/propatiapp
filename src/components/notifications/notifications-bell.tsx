'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, RefreshCw, X, ArrowRight } from 'lucide-react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';
import { createNotificationSound } from '@/lib/notification-utils';
import { NotificationsPanel } from './notifications-dropdown';
import type { Notification } from './notification-card';
import { useHeaderOverlay } from '@/components/layout/header-overlay-context';

interface NotificationsBellProps {
  position?: 'left' | 'right';
  userRole?: string;
  viewAllHref?: string;
  enableSound?: boolean;
}

export function NotificationsBell({
  position = 'right',
  userRole,
  viewAllHref,
  enableSound = false,
}: NotificationsBellProps) {
  const { isOpen, setOpen } = useHeaderOverlay('notifications');
  const setIsOpen = setOpen;
  const [unreadCount, setUnreadCount] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const previousUnreadCount = useRef(0);
  const pollInterval = useRef<NodeJS.Timeout | null>(null);
  const notificationSound = useRef(createNotificationSound());
  const router = useRouter();

  const fetchUnreadCount = useCallback(async () => {
    try {
      const response = await fetch('/api/notifications/unread-count');
      if (!response.ok) return;

      const data = await response.json();
      const newCount = data.count || 0;

      if (newCount > previousUnreadCount.current && previousUnreadCount.current > 0) {
        setIsAnimating(true);
        setTimeout(() => setIsAnimating(false), 1000);

        if (enableSound && notificationSound.current) {
          notificationSound.current.play().catch(() => {
            // Ignore errors (e.g., user hasn't interacted with page yet)
          });
        }
      }

      previousUnreadCount.current = newCount;
      setUnreadCount(newCount);
    } catch (error) {
      console.error('Failed to fetch unread count:', error);
    }
  }, [enableSound]);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/notifications?limit=10&unreadOnly=false');
      if (!response.ok) throw new Error('Failed to fetch notifications');
      const data = await response.json();
      setNotifications(data.data || []);
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUnreadCount();
  }, [fetchUnreadCount]);

  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen]);

  useEffect(() => {
    const startPolling = () => {
      if (pollInterval.current) {
        clearInterval(pollInterval.current);
      }
      pollInterval.current = setInterval(() => {
        fetchUnreadCount();
      }, 30000);
    };

    const stopPolling = () => {
      if (pollInterval.current) {
        clearInterval(pollInterval.current);
        pollInterval.current = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopPolling();
      } else {
        fetchUnreadCount();
        startPolling();
      }
    };

    if (!document.hidden) {
      startPolling();
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchUnreadCount]);

  const handleClose = () => {
    setIsOpen(false);
    fetchUnreadCount();
  };

  const handleOpenChange = (next: boolean) => {
    setIsOpen(next);
    if (!next) fetchUnreadCount();
  };

  const roleSegment = userRole === 'estate_manager' ? 'estate-manager' : userRole || 'tenant';
  const notificationsHref =
    viewAllHref || `/dashboard/${roleSegment}/notifications`;

  const handleNotificationClick = async (notification: Notification) => {
    try {
      await fetch(`/api/notifications/${notification.id}/read`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ read: true }),
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, read: true } : n))
      );
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    }

    const actionUrl = (notification.data?.actionUrl || notification.actionUrl) as string | undefined;
    if (actionUrl) {
      router.push(actionUrl);
    }

    handleClose();
  };

  const handleMarkAllRead = async () => {
    try {
      setMarkingAll(true);
      const response = await fetch('/api/notifications/mark-all-read', {
        method: 'POST',
      });
      if (!response.ok) throw new Error('Failed to mark all as read');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
      previousUnreadCount.current = 0;
    } catch (error) {
      console.error('Failed to mark all as read:', error);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <PopoverPrimitive.Root open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverPrimitive.Trigger asChild>
        <button
        className={cn(
          'relative rounded-lg p-2 transition-colors',
          'bg-surface-elevated text-foreground border border-border hover:bg-surface/50',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          isAnimating && 'animate-bounce'
        )}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
      >
        <Bell className="w-5 h-5" />

        {/* Unread badge */}
        {unreadCount > 0 && (
          <span
            className={cn(
              'absolute -top-1 -right-1 min-w-[20px] h-5 px-1.5 bg-accent text-accent-foreground text-xs font-bold rounded-full',
              'flex items-center justify-center',
              'animate-in fade-in zoom-in duration-200'
            )}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}

        {/* Pulse animation for new notifications */}
        {isAnimating && (
          <span className="absolute -top-1 -right-1 w-5 h-5 bg-accent rounded-full animate-ping" />
        )}
      </button>
      </PopoverPrimitive.Trigger>

      {isOpen && (
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            align={position === 'right' ? 'end' : 'start'}
            sideOffset={8}
            collisionPadding={16}
            className="z-[60] w-[calc(100vw-2rem)] max-w-[30rem] overflow-hidden rounded-xl border border-border/80 bg-popover text-popover-foreground shadow-2xl outline-none"
            role="dialog"
            aria-label="Notifications"
          >
          <div className="flex items-center justify-between border-b border-border/70 bg-muted/20 px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Bell className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold leading-5 text-popover-foreground">Notifications</h2>
                <p className="max-w-[12rem] truncate text-xs text-muted-foreground">
                  {unreadCount > 0 ? 'Keep up with your workspace' : "You're all caught up"}
                </p>
              </div>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">
                  {unreadCount} new
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={fetchNotifications}
                disabled={loading || markingAll}
                className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:pointer-events-none disabled:opacity-50"
                aria-label="Refresh notifications"
              >
                <RefreshCw className={cn('size-4', loading && 'animate-spin')} aria-hidden="true" />
              </button>
              <button
                onClick={handleClose}
                className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                aria-label="Close notifications"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="max-h-[calc(100dvh-14rem)] overflow-y-auto overscroll-contain">
            <NotificationsPanel
            notifications={notifications}
            loading={loading}
            onNotificationClick={handleNotificationClick}
          />
          </div>

          {notifications.length > 0 && (
            <div className="flex items-center justify-between gap-3 border-t border-border/70 bg-muted/20 px-4 py-3">
              {unreadCount > 0 ? (
                <button
                  onClick={handleMarkAllRead}
                  disabled={markingAll}
                  className="min-h-9 rounded-lg px-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10 hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {markingAll ? 'Marking...' : 'Mark all read'}
                </button>
              ) : null}
              <Link
                href={notificationsHref}
                onClick={handleClose}
                className={cn(
                  'inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary transition-colors hover:bg-primary/10 hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                  unreadCount === 0 && 'ml-auto'
                )}
              >
                View all
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          )}
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      )}
    </PopoverPrimitive.Root>
  );
}
