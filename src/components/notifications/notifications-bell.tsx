'use client';

import { useTranslations } from 'next-intl';
import { useState, useEffect, useCallback, useRef } from 'react';

import { Bell } from 'lucide-react';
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
  const [isAnimating, setIsAnimating] = useState(false);
  const previousUnreadCount = useRef(0);
  const pollInterval = useRef<NodeJS.Timeout | null>(null);
  const notificationSound = useRef(createNotificationSound());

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
          <Bell size={19} className={isAnimating ? 'motion-safe:animate-bounce' : undefined} />
          {unreadCount > 0 && <span>{unreadCount > 99 ? '99+' : unreadCount}</span>}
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
