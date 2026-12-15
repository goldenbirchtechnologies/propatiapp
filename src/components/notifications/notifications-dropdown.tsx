'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BellOff, CheckCheck, RefreshCw, X, CircleAlert } from 'lucide-react';
import { useNotificationText } from '@/i18n/notifications';
import { useEntrance } from '@/hooks/useEntrance';
import { eventHref, eventMeta } from './events';
import type { Notification } from './notification-card';
import s from './notifications.module.css';

interface NotificationsDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  position?: 'left' | 'right';
  userRole?: string;
  viewAllHref?: string;
  count?: number;
  refreshCount?: () => void;
  embedded?: boolean;
}

export function NotificationsDropdown({
  isOpen,
  onClose,
  position = 'right',
  userRole = 'tenant',
  viewAllHref,
  count,
  refreshCount,
  embedded,
}: NotificationsDropdownProps) {
  const copyText = useTranslations();

  const localize = useNotificationText();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [unread, setUnread] = useState(false);
  const [revision, setRevision] = useState(0);
  const [expanded, setExpanded] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const feedRef = useEntrance<HTMLDivElement>('notice', isOpen && !loading ? 'ready' : null);
  const router = useRouter();
  const role = userRole === 'estate_manager' ? 'estate-manager' : userRole;
  const total = count ?? items.filter((n) => !n.read).length;

  useEffect(() => {
    if (embedded || !isOpen) return;
    const outside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) onClose();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [embedded, isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const controller = new AbortController();
    const { signal } = controller;
    setError('');
    setLoading(true);
    setExpanded('');
    refreshCount?.();
    async function load() {
      try {
        const response = await fetch('/api/notifications?limit=10&unreadOnly=' + unread, {
          signal,
        });
        if (!response.ok) throw new Error();
        const payload = await response.json();
        if (!signal.aborted) setItems(payload.data ?? []);
      } catch {
        if (!signal.aborted) {
          setItems([]);
          setError('Could not load notifications.');
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [isOpen, revision, unread, refreshCount]);

  async function markRead(item?: Notification) {
    setBusy(item?.id ?? 'all');
    setError('');
    try {
      const response = item
        ? await fetch('/api/notifications/' + item.id + '/read', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ read: true }),
          })
        : await fetch('/api/notifications/mark-all-read', { method: 'POST' });
      if (!response.ok) throw new Error();
      setItems((current) =>
        current.map((n) => (!item || item.id === n.id ? { ...n, read: true } : n))
      );
      window.dispatchEvent(new Event('notifications:dropdown-updated'));
      if (unread) setRevision((v) => v + 1);
      else refreshCount?.();
      return true;
    } catch {
      setError('Could not mark as read. Try again.');
      return false;
    } finally {
      setBusy('');
    }
  }

  async function open(item: Notification) {
    const href = eventHref(item, role);
    if (!item.read && !(await markRead(item))) return;
    if (href) {
      onClose();
      router.push(href);
    } else setExpanded((old) => (old === item.id ? '' : item.id));
  }

  if (!isOpen) return null;
  return (
    <div
      ref={root}
      className={s.panel}
      data-position={position}
      role={embedded ? undefined : 'dialog'}
      aria-label={embedded ? undefined : copyText('navigation.notifications')}
    >
      <header>
        <h2>{copyText('navigation.notifications')}</h2>
        <button
          type="button"
          onClick={() => setRevision((v) => v + 1)}
          disabled={loading || !!busy}
          aria-label="Refresh notifications"
        >
          <RefreshCw size={16} className={loading ? 'motion-safe:animate-spin' : ''} />
        </button>
        <button type="button" onClick={onClose} aria-label="Close notifications">
          <X size={18} />
        </button>
      </header>
      <div className={s.filters}>
        <button aria-pressed={!unread} disabled={!!busy} onClick={() => setUnread(false)}>
          {copyText('common.all')}
        </button>
        <button aria-pressed={unread} disabled={!!busy} onClick={() => setUnread(true)}>
          {copyText('dashboard.unread')} {total > 0 && <span>{total}</span>}
        </button>
        {total > 0 && (
          <button className={s.mark} onClick={() => markRead()} disabled={loading || !!busy}>
            <CheckCheck size={16} />
            {busy === 'all' ? 'Marking…' : 'Mark all read'}
          </button>
        )}
      </div>
      <div ref={feedRef} className={s.feed} aria-busy={loading}>
        {error && (
          <div role="alert" className={s.notice}>
            <CircleAlert size={23} />
            {error}
            <button onClick={() => setRevision((v) => v + 1)}>{copyText('common.refresh')}</button>
          </div>
        )}
        {loading ? (
          <div aria-label={copyText('dashboard.loadingNotifications')}>
            {[1, 2, 3].map((i) => (
              <div key={i} className={s.skeleton} />
            ))}
          </div>
        ) : !items.length && !error ? (
          <div className={s.notice}>
            <BellOff size={24} />
            {unread ? copyText('dashboard.youReAllCaughtUp') : copyText('dashboard.noNotificationsYet')}
          </div>
        ) : (
          items.map((item) => {
            const { icon: Icon, category, title: fallback } = eventMeta(item);
            const {title, body, when} = localize(item, fallback);
            return (
              <button
                key={item.id}
                type="button"
                className={s.row}
                data-read={item.read}
                disabled={!!busy}
                onClick={() => open(item)}
              >
                <span className={s.symbol} data-category={category}>
                  <Icon size={18} />
                </span>
                <span className={s.copy}>
                  <span className={s.line}>
                    <strong>{title}</strong>
                    <time>{when}</time>
                    {!item.read && (
                      <i>
                        <span className="sr-only">{copyText('dashboard.unread')}</span>
                      </i>
                    )}
                  </span>
                  <span className={expanded === item.id ? '' : 'line-clamp-2'}>{body}</span>
                </span>
              </button>
            );
          })
        )}
      </div>
      <Link href={viewAllHref || '/dashboard/' + role + '/notifications'} onClick={onClose}>
        View all notifications <ArrowRight size={15} />
      </Link>
    </div>
  );
}
