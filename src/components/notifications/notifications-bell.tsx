'use client';

import { useTranslations } from 'next-intl';
import { useState, useEffect, useCallback, useRef } from 'react';

import { Bell } from 'lucide-react';
import { useEntrance } from '@/hooks/useEntrance';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { createNotificationSound } from '@/lib/notification-utils';
import { NotificationsDropdown } from './notifications-dropdown';
import styles from './notifications.module.css';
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
  const copyText = useTranslations();

  const { isOpen, setOpen } = useHeaderOverlay('notifications');
  const setIsOpen = setOpen;
  const [unreadCount, setUnreadCount] = useState(0);
  const countRef = useEntrance<HTMLSpanElement>('count', unreadCount || null);
  const previousUnreadCount = useRef(0);
  const pollInterval = useRef<NodeJS.Timeout | null>(null);
  const unreadRequest = useRef<AbortController | null>(null);
  const unreadRequestId = useRef(0);
  const notificationSound = useRef(createNotificationSound());

  const fetchUnreadCount = useCallback(async () => {
    const requestId = ++unreadRequestId.current;
    unreadRequest.current?.abort();
    const controller = new AbortController();
    unreadRequest.current = controller;

    try {
      const response = await fetch('/api/notifications/unread-count', {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) return;

      const data = await response.json();
      if (controller.signal.aborted || requestId !== unreadRequestId.current) return;
      const newCount = data.count || 0;

      if (newCount > previousUnreadCount.current && previousUnreadCount.current > 0) {
        if (enableSound && notificationSound.current) {
          notificationSound.current.play().catch(() => {
            // Ignore errors (e.g., user hasn't interacted with page yet)
          });
        }
      }

      previousUnreadCount.current = newCount;
      setUnreadCount(newCount);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('Failed to fetch unread count:', error);
    } finally {
      if (unreadRequest.current === controller) {
        unreadRequest.current = null;
      }
    }
  }, [enableSound]);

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
      void fetchUnreadCount();
      startPolling();
    }

    window.addEventListener('notifications:inbox-updated', fetchUnreadCount);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stopPolling();
      unreadRequest.current?.abort();
      unreadRequest.current = null;
      window.removeEventListener('notifications:inbox-updated', fetchUnreadCount);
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

  return (
    <PopoverPrimitive.Root open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          className={styles.bell}
          data-notifications aria-label={copyText('navigation.notifications') + (unreadCount ? ' (' + unreadCount + ')' : '')}
        >
          <Bell size={19} />
          {unreadCount > 0 && <span ref={countRef}>{unreadCount > 99 ? '99+' : unreadCount}</span>}
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align={position === 'right' ? 'end' : 'start'}
          sideOffset={12}
          collisionPadding={12}
          className={styles.popover}
          aria-label={copyText('navigation.notifications')}
        >
          <NotificationsDropdown
            isOpen={isOpen}
            userRole={userRole}
            viewAllHref={viewAllHref}
            onClose={handleClose}
            count={unreadCount}
            refreshCount={fetchUnreadCount}
            embedded
          />
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
