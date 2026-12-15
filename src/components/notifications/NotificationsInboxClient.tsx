'use client';

import { useTranslations, useLocale } from 'next-intl';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bell, Check, CheckCheck, Mail, Search, SlidersHorizontal, X } from 'lucide-react';
import { eventHref, eventMeta, dayGroup, CATEGORIES, type Category, type Filter } from './events';
import styles from './notifications.module.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useStaticLabel } from '@/i18n/labels';
import { useNotificationText } from '@/i18n/notifications';
import { useEntrance } from '@/hooks/useEntrance';

export interface InboxNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  read: boolean;
  createdAt: string;
  actionUrl?: string;
}

export default function NotificationsInboxClient({ role = 'landlord' }: { role?: string }) {
  const copyText = useTranslations();

  const label = useStaticLabel();
  const localize = useNotificationText();
  const roleSlug = role === 'estate_manager' ? 'estate-manager' : role;
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<'' | 'load' | 'mark'>('');
  const [filter, setFilter] = useState<Filter>('all');
  const [category, setCategory] = useState<Category>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(
    async (pageNumber = 1, append = false) => {
      try {
        setError('');
        if (append) setLoadingMore(true);
        else setLoading(true);
        const unreadOnly = filter === 'unread' ? '&unreadOnly=true' : '';
        const response = await fetch(`/api/notifications?page=${pageNumber}&limit=50${unreadOnly}`);
        if (!response.ok) throw new Error();
        const payload = await response.json();
        const next = Array.isArray(payload.data) ? payload.data : [];
        setNotifications((current) => (append ? [...current, ...next] : next));
        setHasMore(Boolean(payload.pagination?.page < payload.pagination?.totalPages));
        setPage(pageNumber);
      } catch {
        setError('load');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filter]
  );

  useEffect(() => {
    void load();
    const sync = () => {
      void load();
    };
    window.addEventListener('notifications:dropdown-updated', sync);
    return () => window.removeEventListener('notifications:dropdown-updated', sync);
  }, [load]);

  const unreadCount = notifications.filter((item) => !item.read).length;
  const filtered = useMemo(
    () =>
      notifications.filter((item) => {
        const meta = eventMeta(item);
        const display = localize(item, meta.title);
        const text = `${display.title} ${display.body} ${meta.title} ${item.title} ${item.body}`.toLowerCase();
        return (
          (filter === 'all' ||
            (filter === 'unread' && !item.read) ||
            (filter === 'read' && item.read)) &&
          (category === 'all' || meta.category === category) &&
          (!query.trim() || text.includes(query.trim().toLowerCase()))
        );
      }),
    [notifications, filter, category, query, localize]
  );

  const grouped = useMemo(
    () =>
      filtered.reduce<Record<string, InboxNotification[]>>((result, item) => {
        const group = dayGroup(item.createdAt);
        (result[group] ||= []).push(item);
        return result;
      }, {}),
    [filtered]
  );

  const feedRef = useEntrance<HTMLDivElement>('notice', loading || error || !filtered.length ? null : filter);

  const setRead = async (id: string, read: boolean) => {
    const previous = notifications;
    setNotifications((current) =>
      current.map((item) => (item.id === id ? { ...item, read } : item))
    );
    try {
      const response = await fetch(`/api/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ read }),
      });
      if (!response.ok) throw new Error('Could not update notification.');
      window.dispatchEvent(new Event('notifications:inbox-updated'));
    } catch {
      setNotifications(previous);
    }
  };

  const markAll = async () => {
    setBusy('all');
    try {
      const response = await fetch('/api/notifications/mark-all-read', { method: 'POST' });
      if (!response.ok) throw new Error();
      setNotifications((current) => current.map((item) => ({ ...item, read: true })));
      window.dispatchEvent(new Event('notifications:inbox-updated'));
    } catch {
      setError('mark');
    } finally {
      setBusy(null);
    }
  };

  const bulkRead = async () => {
    await Promise.all(selected.map((id) => setRead(id, true)));
    setSelected([]);
  };
  const toggleSelected = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    );
  const open = async (item: InboxNotification) => {
    if (!item.read) await setRead(item.id, true);
    const actionUrl = eventHref(item, roleSlug);
    if (actionUrl) window.location.assign(actionUrl);
  };

  return (
    <main className={styles.inbox}>
      <header className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1>{copyText('navigation.notifications')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {copyText('inbox.subtitle')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href={`/dashboard/${roleSlug}/settings/notifications`}>
              <SlidersHorizontal className="mr-2 h-4 w-4" />
              {copyText('account.notificationSettings')}
            </Link>
          </Button>
          {unreadCount > 0 && (
            <Button size="sm" onClick={markAll} disabled={busy === 'all'}>
              <CheckCheck className="mr-2 h-4 w-4" />
              {busy === 'all' ? copyText('inbox.marking') : copyText('dashboard.markAllAsRead')}
            </Button>
          )}
        </div>
      </header>
      <section className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-col gap-3 border-b border-zinc-200 p-3 dark:border-zinc-800 sm:p-4">
          <div className={styles.filters}>
            {(['all', 'unread', 'read'] as Filter[]).map((item) => (
              <button
                key={item === 'all' ? copyText('common.all') : copyText(`dashboard.${item}`)}
                aria-pressed={filter === item}
                onClick={() => setFilter(item)}
                className="capitalize"
              >
                {item}
                {item === 'unread' && unreadCount > 0 ? ` (${unreadCount})` : ''}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 md:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={copyText('account.searchNotifications')}
                aria-label={copyText('account.searchNotifications')}
                className="pl-9"
              />
            </div>
            <select
              aria-label={copyText('account.notificationCategory')}
              value={category}
              onChange={(event) => setCategory(event.target.value as Category)}
              className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none focus:ring-2 focus:ring-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
            >
              {CATEGORIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {label(item.label)}
                </option>
              ))}
            </select>
          </div>
          {selected.length > 0 && (
            <div className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
              <span>{copyText('inbox.selected', {count: selected.length})}</span>
              <Button size="sm" variant="outline" onClick={bulkRead}>
                <Check className="mr-1.5 h-4 w-4" />
                {copyText('account.markAsRead')}
              </Button>
              <button
                onClick={() => setSelected([])}
                className="ml-auto rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                aria-label={copyText('account.clearSelection')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
        {error ? (
          <div className="p-10 text-center">
            <p className="font-medium text-zinc-900 dark:text-white">
              {copyText('account.couldNotLoadNotifications')}
            </p>
            <p className="mt-1 text-sm text-zinc-500">{error === 'mark' ? copyText('inbox.markFailed') : copyText('account.couldnTLoadNotificationsPleaseTryAgain')}</p>
            <Button className="mt-4" onClick={() => load()}>
              {copyText('common.tryAgain')}
            </Button>
          </div>
        ) : loading ? (
          <InboxSkeleton />
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Bell className="mx-auto h-8 w-8 text-zinc-300 dark:text-zinc-700" />
            <p className="mt-3 font-medium text-zinc-900 dark:text-white">
              {query || category !== 'all'
                ? copyText('account.noMatchingNotifications')
                : filter === 'unread'
                  ? copyText('account.youAreAllCaughtUp')
                  : copyText('dashboard.noNotificationsYet')}
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              {query || category !== 'all'
                ? copyText('inbox.different')
                : copyText('inbox.activity')}
            </p>
          </div>
        ) : (
          <div ref={feedRef}>
            {['Today', 'Yesterday', 'This week', 'Earlier'].map((group) =>
              grouped[group]?.length ? (
                <section key={group} aria-labelledby={`group-${group.replace(' ', '-')}`}>
                  <h2
                    id={`group-${group.replace(' ', '-')}`}
                    className="px-4 pb-2 pt-5 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400 sm:px-6"
                  >
                    {label(group)}
                  </h2>
                  {grouped[group].map((item) => (
                    <NotificationRow
                      key={item.id}
                      item={item}
                      hasAction={!!eventHref(item, roleSlug)}
                      selected={selected.includes(item.id)}
                      onSelect={toggleSelected}
                      onOpen={open}
                      onMarkRead={setRead}
                    />
                  ))}
                </section>
              ) : null
            )}
            {hasMore && (
              <div className="flex justify-center border-t border-zinc-100 p-4 dark:border-zinc-900">
                <Button
                  variant="outline"
                  onClick={() => load(page + 1, true)}
                  disabled={loadingMore}
                >
                  {loadingMore ? copyText('common.loading') : copyText('account.loadMore')}
                </Button>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

function NotificationRow({
  hasAction,
  item,
  selected,
  onSelect,
  onOpen,
  onMarkRead,
}: {
  item: InboxNotification;
  hasAction: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
  onOpen: (item: InboxNotification) => void;
  onMarkRead: (id: string, read: boolean) => void;
}) {
  const copyText = useTranslations();

  const regionTag = useLocale() + '-NG';

  const meta = eventMeta(item);
  const display = useNotificationText()(item, meta.title);
  const Icon = meta.icon;

  return (
    <article
      className={cn(
        'group flex gap-3 border-t border-zinc-100 px-4 py-4 transition-colors dark:border-zinc-900 sm:px-6',
        !item.read && 'bg-emerald-50/45 dark:bg-emerald-950/10'
      )}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={() => onSelect(item.id)}
        aria-label={copyText('inbox.choose', {title: display.title})}
        className="mt-1 h-4 w-4 rounded border-zinc-300 accent-emerald-600"
      />
      <button
        onClick={() => onOpen(item)}
        className="flex min-w-0 flex-1 gap-3 text-left [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        <span className={styles.symbol} data-category={meta.category}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <strong
              className={cn(
                'text-sm',
                item.read
                  ? 'font-medium text-zinc-700 dark:text-zinc-300'
                  : 'font-semibold text-zinc-950 dark:text-white'
              )}
            >
              {display.title}
            </strong>
            {!item.read && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-label={copyText('dashboard.unread')} />
            )}
          </span>
          <span
            className={cn(
              'mt-1 block text-sm',
              item.read ? 'text-zinc-500' : 'text-zinc-600 dark:text-zinc-400'
            )}
          >
            {display.body}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span>{display.when}</span>
            <span aria-hidden="true">·</span>
            <time
              dateTime={item.createdAt}
              title={new Date(item.createdAt).toLocaleString(regionTag)}
            >
              {new Date(item.createdAt).toLocaleDateString(regionTag)}
            </time>
            {hasAction && (
              <span className="text-emerald-700 dark:text-emerald-400">{copyText('inbox.details')}</span>
            )}
          </span>
        </span>
      </button>
      <div className="flex items-start gap-1">
        <button
          onClick={() => onMarkRead(item.id, !item.read)}
          className="rounded-md p-2 text-muted-foreground sm:opacity-0 transition-opacity hover:bg-zinc-100 hover:text-zinc-700 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
          aria-label={item.read ? copyText('account.markAsUnread') : copyText('account.markAsRead')}
        >
          {item.read ? <Mail className="h-4 w-4" /> : <Check className="h-4 w-4" />}
        </button>
      </div>
    </article>
  );
}
function InboxSkeleton() {
  return (
    <div className="space-y-5 p-6">
      {[1, 2, 3].map((item) => (
        <div key={item} className="flex animate-pulse gap-3">
          <div className="h-9 w-9 rounded-lg bg-zinc-100 dark:bg-zinc-900" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/5 rounded bg-zinc-100 dark:bg-zinc-900" />
            <div className="h-3 w-4/5 rounded bg-zinc-100 dark:bg-zinc-900" />
            <div className="h-3 w-1/5 rounded bg-zinc-100 dark:bg-zinc-900" />
          </div>
        </div>
      ))}
    </div>
  );
}
