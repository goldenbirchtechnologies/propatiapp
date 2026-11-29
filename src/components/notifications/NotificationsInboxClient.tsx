'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle, Bell, Building2, Check, CheckCheck,
  CircleDollarSign, FileText, Mail, MessageSquare, Search,
  ShieldCheck, SlidersHorizontal, Wrench, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { formatNotificationTimeRelative } from '@/lib/notification-utils';

export interface InboxNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

type Category = 'all' | 'messages' | 'agents' | 'properties' | 'payments' | 'maintenance' | 'tenancy' | 'system';
type Filter = 'all' | 'unread' | 'read';

const EVENT_LABELS: Record<string, { title: string; category: Exclude<Category, 'all'>; icon: typeof Bell }> = {
  agent_invite_sent: { title: 'Agent invitation sent', category: 'agents', icon: Mail },
  agent_invite_accepted: { title: 'Agent invitation accepted', category: 'agents', icon: ShieldCheck },
  agent_revoked: { title: 'Agent access revoked', category: 'agents', icon: ShieldCheck },
  message: { title: 'New message', category: 'messages', icon: MessageSquare },
  message_received: { title: 'New message', category: 'messages', icon: MessageSquare },
  message_new: { title: 'New message', category: 'messages', icon: MessageSquare },
  payment_received: { title: 'Payment received', category: 'payments', icon: CircleDollarSign },
  payment_pending: { title: 'Payment pending', category: 'payments', icon: CircleDollarSign },
  payment_failed: { title: 'Payment failed', category: 'payments', icon: CircleDollarSign },
  maintenance_ticket_created: { title: 'Maintenance request created', category: 'maintenance', icon: Wrench },
  maintenance_ticket_resolved: { title: 'Maintenance request resolved', category: 'maintenance', icon: Wrench },
  listing_approved: { title: 'Property listing approved', category: 'properties', icon: Building2 },
  listing_rejected: { title: 'Property listing needs changes', category: 'properties', icon: Building2 },
  listing_flagged: { title: 'Property listing flagged', category: 'properties', icon: Building2 },
  agreement_created: { title: 'Tenancy agreement created', category: 'tenancy', icon: FileText },
  agreement_signed: { title: 'Tenancy agreement signed', category: 'tenancy', icon: FileText },
  agreement_completed: { title: 'Tenancy agreement completed', category: 'tenancy', icon: FileText },
  rent_due: { title: 'Rent payment due', category: 'payments', icon: CircleDollarSign },
  rent_overdue: { title: 'Rent payment overdue', category: 'payments', icon: CircleDollarSign },
  system_alert: { title: 'System alert', category: 'system', icon: AlertCircle },
  system_update: { title: 'System update', category: 'system', icon: Bell },
};

const CATEGORIES: Array<{ value: Category; label: string }> = [
  { value: 'all', label: 'All categories' }, { value: 'messages', label: 'Messages' },
  { value: 'agents', label: 'Agents' }, { value: 'properties', label: 'Properties' },
  { value: 'payments', label: 'Payments' }, { value: 'maintenance', label: 'Maintenance' },
  { value: 'tenancy', label: 'Tenancy & leasing' }, { value: 'system', label: 'System' },
];

function eventMeta(notification: InboxNotification) {
  const normalizedType = notification.type.toLowerCase();
  if (EVENT_LABELS[normalizedType]) return EVENT_LABELS[normalizedType];
  const readableTitle = notification.title && !notification.title.includes('_')
    ? notification.title
    : normalizedType.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  return { title: readableTitle || 'Notification', category: 'system' as const, icon: Bell };
}

function dayGroup(date: string) {
  const value = new Date(date);
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const timestamp = value.getTime();
  if (timestamp >= start) return 'Today';
  if (timestamp >= start - 86400000) return 'Yesterday';
  if (timestamp >= start - 604800000) return 'This week';
  return 'Earlier';
}

export default function NotificationsInboxClient({ role = 'landlord' }: { role?: string }) {
  const roleSlug = role === 'estate_manager' ? 'estate-manager' : role;
  const [notifications, setNotifications] = useState<InboxNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [category, setCategory] = useState<Category>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async (pageNumber = 1, append = false) => {
    try {
      setError('');
      if (append) setLoadingMore(true); else setLoading(true);
      const unreadOnly = filter === 'unread' ? '&unreadOnly=true' : '';
      const response = await fetch(`/api/notifications?page=${pageNumber}&limit=50${unreadOnly}`);
      if (!response.ok) throw new Error('We could not load your notifications.');
      const payload = await response.json();
      const next = Array.isArray(payload.data) ? payload.data : [];
      setNotifications((current) => append ? [...current, ...next] : next);
      setHasMore(Boolean(payload.pagination?.page < payload.pagination?.totalPages));
      setPage(pageNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not load your notifications.');
    } finally {
      setLoading(false); setLoadingMore(false);
    }
  }, [filter]);

  useEffect(() => { void load(); }, [load]);

  const unreadCount = notifications.filter((item) => !item.read).length;
  const filtered = useMemo(() => notifications.filter((item) => {
    const meta = eventMeta(item);
    const text = `${meta.title} ${item.title} ${item.body}`.toLowerCase();
    return (filter === 'all' || (filter === 'unread' && !item.read) || (filter === 'read' && item.read))
      && (category === 'all' || meta.category === category)
      && (!query.trim() || text.includes(query.trim().toLowerCase()));
  }), [notifications, filter, category, query]);

  const grouped = useMemo(() => filtered.reduce<Record<string, InboxNotification[]>>((result, item) => {
    const group = dayGroup(item.createdAt); (result[group] ||= []).push(item); return result;
  }, {}), [filtered]);

  const setRead = async (id: string, read: boolean) => {
    const previous = notifications;
    setNotifications((current) => current.map((item) => item.id === id ? { ...item, read } : item));
    try {
      const response = await fetch(`/api/notifications/${id}/read`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ read }) });
      if (!response.ok) throw new Error('Could not update notification.');
    } catch { setNotifications(previous); }
  };

  const markAll = async () => {
    setBusy('all');
    try { const response = await fetch('/api/notifications/mark-all-read', { method: 'POST' }); if (!response.ok) throw new Error(); setNotifications((current) => current.map((item) => ({ ...item, read: true }))); } finally { setBusy(null); }
  };

  const bulkRead = async () => { await Promise.all(selected.map((id) => setRead(id, true))); setSelected([]); };
  const toggleSelected = (id: string) => setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const open = (item: InboxNotification) => { if (!item.read) void setRead(item.id, true); const actionUrl = item.data?.actionUrl; if (typeof actionUrl === 'string' && actionUrl) window.location.assign(actionUrl); };

  return <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
    <header className="flex flex-col gap-4 border-b border-zinc-200 pb-6 dark:border-zinc-800 sm:flex-row sm:items-start sm:justify-between">
      <div><p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-600">Inbox</p><h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">Notifications</h1><p className="mt-1 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">Stay informed about activities across your properties, agents and financial operations.</p></div>
      <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" asChild><Link href={`/dashboard/${roleSlug}/settings/notifications`}><SlidersHorizontal className="mr-2 h-4 w-4" />Notification settings</Link></Button>{unreadCount > 0 && <Button size="sm" onClick={markAll} disabled={busy === 'all'}><CheckCheck className="mr-2 h-4 w-4" />{busy === 'all' ? 'Marking…' : 'Mark all as read'}</Button>}</div>
    </header>
    <section aria-label="Notification summary" className="grid grid-cols-3 gap-3 py-5 sm:gap-4"><Summary label="Unread" value={notifications.filter((item) => !item.read).length} tone="emerald" /><Summary label="Read" value={notifications.filter((item) => item.read).length} tone="slate" /><Summary label="Total" value={notifications.length} tone="blue" /></section>
    <section className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex flex-col gap-3 border-b border-zinc-200 p-3 dark:border-zinc-800 sm:p-4"><div className="flex flex-wrap items-center gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">{(['all', 'unread', 'read'] as Filter[]).map((item) => <button key={item} onClick={() => setFilter(item)} className={cn('rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500', filter === item ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white')}>{item}{item === 'unread' && unreadCount > 0 ? ` (${unreadCount})` : ''}</button>)}</div><div className="flex flex-col gap-2 md:flex-row"><div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search notifications" aria-label="Search notifications" className="pl-9" /></div><select value={category} onChange={(event) => setCategory(event.target.value as Category)} className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm text-zinc-700 outline-none focus:ring-2 focus:ring-emerald-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">{CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>{selected.length > 0 && <div className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400"><span>{selected.length} selected</span><Button size="sm" variant="outline" onClick={bulkRead}><Check className="mr-1.5 h-4 w-4" />Mark as read</Button><button onClick={() => setSelected([])} className="ml-auto rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Clear selection"><X className="h-4 w-4" /></button></div>}</div>
      {error ? <div className="p-10 text-center"><p className="font-medium text-zinc-900 dark:text-white">Could not load notifications</p><p className="mt-1 text-sm text-zinc-500">{error}</p><Button className="mt-4" onClick={() => load()}>Try again</Button></div> : loading ? <InboxSkeleton /> : filtered.length === 0 ? <div className="p-12 text-center"><Bell className="mx-auto h-8 w-8 text-zinc-300 dark:text-zinc-700" /><p className="mt-3 font-medium text-zinc-900 dark:text-white">{query || category !== 'all' ? 'No matching notifications' : filter === 'unread' ? 'You are all caught up' : 'No notifications yet'}</p><p className="mt-1 text-sm text-zinc-500">{query || category !== 'all' ? 'Try a different search or category.' : 'Activity from your properties and team will appear here.'}</p></div> : <div>{['Today', 'Yesterday', 'This week', 'Earlier'].map((group) => grouped[group]?.length ? <section key={group} aria-labelledby={`group-${group}`}><h2 id={`group-${group}`} className="px-4 pb-2 pt-5 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400 sm:px-6">{group}</h2>{grouped[group].map((item) => <NotificationRow key={item.id} item={item} selected={selected.includes(item.id)} onSelect={toggleSelected} onOpen={open} onMarkRead={setRead} />)}</section> : null)}{hasMore && <div className="flex justify-center border-t border-zinc-100 p-4 dark:border-zinc-900"><Button variant="outline" onClick={() => load(page + 1, true)} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more'}</Button></div>}</div>}
    </section>
  </main>;
}

function Summary({ label, value, tone }: { label: string; value: number; tone: 'emerald' | 'slate' | 'blue' }) { return <div className="rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950"><p className="text-xs font-medium text-zinc-500">{label}</p><p className={cn('mt-1 text-2xl font-semibold tabular-nums', tone === 'emerald' ? 'text-emerald-600' : 'text-zinc-900 dark:text-white')}>{value}</p></div>; }
function NotificationRow({ item, selected, onSelect, onOpen, onMarkRead }: { item: InboxNotification; selected: boolean; onSelect: (id: string) => void; onOpen: (item: InboxNotification) => void; onMarkRead: (id: string, read: boolean) => void }) { const meta = eventMeta(item); const Icon = meta.icon; const rawAction = item.data?.actionUrl; const hasAction = typeof rawAction === 'string' && rawAction.length > 0; return <article className={cn('group flex gap-3 border-t border-zinc-100 px-4 py-4 transition-colors dark:border-zinc-900 sm:px-6', !item.read && 'bg-emerald-50/45 dark:bg-emerald-950/10')}><input type="checkbox" checked={selected} onChange={() => onSelect(item.id)} aria-label={`Select ${meta.title}`} className="mt-1 h-4 w-4 rounded border-zinc-300 accent-emerald-600" /><button onClick={() => onOpen(item)} className="flex min-w-0 flex-1 gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"><span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', item.read ? 'bg-zinc-100 text-zinc-500 dark:bg-zinc-900' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400')}><Icon className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-x-2 gap-y-1"><strong className={cn('text-sm', item.read ? 'font-medium text-zinc-700 dark:text-zinc-300' : 'font-semibold text-zinc-950 dark:text-white')}>{meta.title}</strong>{!item.read && <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-label="Unread" />}</span><span className={cn('mt-1 block text-sm', item.read ? 'text-zinc-500' : 'text-zinc-600 dark:text-zinc-400')}>{item.body}</span><span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-400"><span>{formatNotificationTimeRelative(item.createdAt)}</span><span aria-hidden="true">·</span><time dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString('en-NG')}>{new Date(item.createdAt).toLocaleDateString('en-NG')}</time>{hasAction && <span className="text-emerald-700 dark:text-emerald-400">Open details</span>}</span></span></button><div className="hidden items-start gap-1 sm:flex"><button onClick={() => onMarkRead(item.id, !item.read)} className="rounded-md p-2 text-zinc-400 opacity-0 transition-opacity hover:bg-zinc-100 hover:text-zinc-700 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-zinc-900 dark:hover:text-zinc-200" aria-label={item.read ? 'Mark as unread' : 'Mark as read'}>{item.read ? <Mail className="h-4 w-4" /> : <Check className="h-4 w-4" />}</button></div></article>; }
function InboxSkeleton() { return <div className="space-y-5 p-6">{[1, 2, 3].map((item) => <div key={item} className="flex animate-pulse gap-3"><div className="h-9 w-9 rounded-lg bg-zinc-100 dark:bg-zinc-900" /><div className="flex-1 space-y-2"><div className="h-4 w-2/5 rounded bg-zinc-100 dark:bg-zinc-900" /><div className="h-3 w-4/5 rounded bg-zinc-100 dark:bg-zinc-900" /><div className="h-3 w-1/5 rounded bg-zinc-100 dark:bg-zinc-900" /></div></div>)}</div>; }
