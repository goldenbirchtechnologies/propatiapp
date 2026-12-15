'use client';

import { useNotificationText } from '@/i18n/notifications';
import { useLocale, useTranslations } from 'next-intl';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  Info,
  Megaphone,
  ShieldAlert,
  CreditCard,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { FailureState } from '@/components/feedback/FailureState';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

// ─── Types ───────────────────────────────────────────────────────────────────
export type NotificationType =
  | 'payment_received'
  | 'agreement_signed'
  | 'rent_due'
  | 'maintenance_update'
  | 'listing_update'
  | 'system'
  | 'dispute_alert'
  | 'verification_update';

type Notification = {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown> & { detail?: string; actionUrl?: string };
  read: boolean;
  createdAt: string;
};

type NotificationsResponse = {
  success: boolean;
  data: Notification[];
  pagination: { page: number; total: number; totalPages: number };
};

// ─── Status config ────────────────────────────────────────────────────────────
const typeConfig: Record<
  NotificationType,
  { icon: React.ElementType; color: 'green' | 'amber' | 'red' | 'blue' | 'slate' }
> = {
  payment_received: { icon: CreditCard, color: 'green' },
  agreement_signed: { icon: CheckCircle2, color: 'blue' },
  rent_due: { icon: AlertTriangle, color: 'red' },
  maintenance_update: { icon: Info, color: 'amber' },
  listing_update: { icon: Megaphone, color: 'blue' },
  system: { icon: Bell, color: 'slate' },
  dispute_alert: { icon: ShieldAlert, color: 'red' },
  verification_update: { icon: CheckCircle2, color: 'green' },
};

const colorMap: Record<string, string> = {
  green: 'bg-success/10 text-[#006c49] dark:text-emerald-300 border-[#006c49]/20',
  amber: 'bg-warning/10 text-warning border-warning/20',
  red: 'bg-red-500/10 text-red-500 border-red-500/20',
  blue: 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-white/[0.08]',
  slate: 'bg-slate-500/10 text-slate-700 dark:text-slate-200',
};

// ─── Skeleton helpers ────────────────────────────────────────────────────────
const SkeletonRow = () => (
  <div className="card">
    <div className="p-5 flex items-start gap-4">
      <Skeleton className="h-9 w-9 rounded-full flex-shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3 w-16" />
        </div>
        <Skeleton className="h-3 w-3/4" />
      </div>
    </div>
  </div>
);

// ─── Stat Card component ──────────────────────────────────────────────────────

// ─── Empty State ──────────────────────────────────────────────────────────────
function NoNotifications({ filter }: { filter: string }) {
  const copyText = useTranslations();

  return (
    <EmptyState
      variant="bordered"
      size="lg"
      icon={<Bell className="h-5 w-5" />}
      title={filter === 'unread' ? copyText('account.noUnreadNotifications') : copyText('dashboard.noNotificationsYet')}
      description={
        filter === 'unread'
          ? copyText('operations.allCaughtUp')
          : copyText('inbox.emptyTenant')
      }
    />
  );
}

// ─── Notification Row ─────────────────────────────────────────────────────────
function NotificationRow({
  notification,
  onMarkRead,
}: {
  notification: Notification;
  onMarkRead: (id: string, read: boolean) => void;
}) {
  const copyText = useTranslations();

  const display = useNotificationText()(notification);
  const region = useLocale() + '-NG';
  const cfg = typeConfig[notification.type] || typeConfig.system;
  const Icon = cfg.icon;
  const timeStr = new Date(notification.createdAt).toLocaleString(region, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      className={`rounded-xl border border-border transition-colors hover:border-primary ${!notification.read ? 'bg-[var(--tint)]' : 'bg-card'}`}
    >
      <div className="p-5 flex items-start gap-4">
        <div
          className={`h-9 w-9 rounded-full flex items-center justify-center flex-shrink-0 ${colorMap[cfg.color]}`}
        >
          <Icon className="h-4 w-4" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="mb-1 flex flex-wrap items-start justify-between gap-2">
            <p className="font-medium text-sm text-zinc-900 dark:text-white">
              {notification.data?.actionUrl ? (
                <Link
                  className="underline underline-offset-4"
                  href={notification.data.actionUrl}
                  onClick={() => {
                    if (!notification.read) onMarkRead(notification.id, true);
                  }}
                >
                  {display.title}
                </Link>
              ) : (
                display.title
              )}
            </p>
            <span className="text-xs flex-shrink-0 text-zinc-600 dark:text-zinc-400">{timeStr}</span>
          </div>
          <p className="text-sm break-words text-zinc-600 dark:text-zinc-400">{display.body}</p>

          {!notification.read && (
            <div className="mt-2 flex items-center justify-between">
              <Badge variant="secondary" className="text-xs px-2 py-0.5">
                {copyText('account.new')}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs h-7 px-2"
                onClick={(e) => {
                  e.stopPropagation();
                  onMarkRead(notification.id, true);
                }}
              >
                {copyText('account.markRead')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Client Page Component ────────────────────────────────────────────────────
export default function TenantNotificationsClient() {
  const copyText = useTranslations();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(
          '/api/notifications?limit=20&page=' + page + '&unreadOnly=' + (filter === 'unread'),
          { signal: controller.signal }
        );
        if (!response.ok) throw new Error();
        const data: NotificationsResponse = await response.json();
        if (controller.signal.aborted) return;
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
        if (page > Math.max(1, data.pagination.totalPages))
          setPage(Math.max(1, data.pagination.totalPages));
        setNotifications(data.data);
        setError(false);
      } catch {
        if (!controller.signal.aborted)
          setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    setLoading(true);
    void load();
    const timer = window.setInterval(load, 30000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [page, filter, retryCount]);

  async function markRead(id?: string) {
    if (busy) return;
    setNotice(false);
    setBusy(true);
    try {
      const response = await fetch(
        id ? '/api/notifications/' + id + '/read' : '/api/notifications/mark-all-read',
        id
          ? {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ read: true }),
            }
          : { method: 'POST' }
      );
      if (!response.ok) throw new Error();
      setRetryCount((count) => count + 1);
    } catch {
      setNotice(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>{copyText('navigation.notifications')}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {copyText('inbox.tenantSummary')}
          </p>
        </div>
        <Link
          href="/dashboard/tenant/settings?section=notifications"
          className="text-sm font-semibold text-primary hover:underline"
        >
          {copyText('navigation.notificationPreferences')}
        </Link>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div
          role="group"
          aria-label={copyText('account.showNotifications')}
          className="flex gap-1 rounded-xl border border-border bg-card p-1"
        >
          {(['all', 'unread'] as const).map((value) => (
            <button
              key={value}
              aria-pressed={filter === value}
              onClick={() => {
                setFilter(value);
                setPage(1);
              }}
              className="min-h-9 rounded-lg px-4 text-sm font-medium capitalize aria-pressed:bg-[var(--tint)] aria-pressed:text-primary"
            >
              {value === 'all' ? copyText('common.all') : copyText('dashboard.unread')}
              {filter === value && !error && !loading ? ' (' + total + ')' : ''}
            </button>
          ))}
        </div>
        <Button
          variant="outline"
          disabled={busy || loading || !!error || !total}
          onClick={() => markRead()}
        >
          {copyText('dashboard.markAllAsRead')}
        </Button>
      </div>
      {notice && (
        <p role="alert" className="text-sm text-destructive">
          {copyText('inbox.readFailed')}
        </p>
      )}
      {loading ? (
        <div className="space-y-3" role="status" aria-label={copyText('dashboard.loadingNotifications')}>
          {[1, 2, 3].map((i) => (
            <SkeletonRow key={i} />
          ))}
        </div>
      ) : error ? (
        <FailureState
          title={copyText('account.unableToLoadNotifications')}
          description={copyText('errors.pleaseCheckYourConnectionAndTryAgain')}
          onRetry={() => setRetryCount((count) => count + 1)}
        />
      ) : !notifications.length ? (
        <NoNotifications filter={filter} />
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => (
            <NotificationRow key={item.id} notification={item} onMarkRead={markRead} />
          ))}
        </div>
      )}
      {totalPages > 1 && (
        <nav aria-label={copyText('account.notificationPages')} className="flex items-center justify-between text-sm">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
            {copyText('common.previous')}
          </Button>
          {page} / {totalPages}
          <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            {copyText('common.next')}
          </Button>
        </nav>
      )}
    </div>
  );
}
