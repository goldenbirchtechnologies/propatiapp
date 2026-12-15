'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowUpRight, Check, ChevronRight, House, Inbox, LifeBuoy, MessageCircle, Search,
  SlidersHorizontal, SquarePen, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useConversations, useConversation, useMarkAsRead } from '@/hooks/useMessages';
import { Avatar, contactName, formatListTime, propertyTitle, roleName, type Conversation, type Message } from './inbox-shared';
import MessageThread from './MessageThread';
import ConversationDetailsPanel from './ConversationDetailsPanel';
import styles from './inbox.module.css';

type InboxView = 'all' | 'unread' | 'archived';

const ROLE_CONFIG: Record<string, {
  categories: Array<{ label: string; role: string }>;
  startLinks: Array<{ label: string; href: string; detail: string }>;
  supportHref: string;
}> = {
  tenant: {
    categories: [{ label: 'Landlords', role: 'landlord' }, { label: 'Property managers', role: 'estate_manager' }, { label: 'Agents', role: 'agent' }],
    startLinks: [
      { label: 'Browse properties', href: '/dashboard/tenant/search', detail: 'Message the contact on a listing.' },
      { label: 'Short-let reservations', href: '/dashboard/tenant/reservations', detail: 'Open a reservation to contact its host.' },
      { label: 'Maintenance requests', href: '/dashboard/tenant/maintenance', detail: 'Follow up on a property issue.' },
    ],
    supportHref: '/dashboard/tenant/support',
  },
  landlord: {
    categories: [{ label: 'Tenants', role: 'tenant' }, { label: 'Agents', role: 'agent' }, { label: 'Estate managers', role: 'estate_manager' }],
    startLinks: [
      { label: 'Tenants', href: '/dashboard/landlord/tenants', detail: 'Open a tenant record to continue the conversation.' },
      { label: 'My properties', href: '/dashboard/landlord/properties', detail: 'Start from the property connected to the discussion.' },
      { label: 'Short-let management', href: '/dashboard/landlord/short-let', detail: 'Coordinate guest and stay operations.' },
    ],
    supportHref: '/support',
  },
  agent: {
    categories: [{ label: 'Tenants', role: 'tenant' }, { label: 'Landlords', role: 'landlord' }, { label: 'Estate managers', role: 'estate_manager' }],
    startLinks: [
      { label: 'Leads & enquiries', href: '/dashboard/agent/leads', detail: 'Open a lead to respond in its property context.' },
      { label: 'My listings', href: '/dashboard/agent/listings', detail: 'Continue a listing enquiry or viewing discussion.' },
      { label: 'Reservations', href: '/dashboard/agent/short-let/reservations', detail: 'Coordinate a guest stay.' },
    ],
    supportHref: '/support',
  },
  estate_manager: {
    categories: [{ label: 'Tenants', role: 'tenant' }, { label: 'Landlords', role: 'landlord' }, { label: 'Agents', role: 'agent' }],
    startLinks: [
      { label: 'Tenants', href: '/dashboard/estate-manager/tenants', detail: 'Open a tenant record in your managed portfolio.' },
      { label: 'Maintenance', href: '/dashboard/estate-manager/maintenance', detail: 'Coordinate an issue with its property context.' },
      { label: 'Short-let reservations', href: '/dashboard/estate-manager/shortlets/reservations', detail: 'Open a reservation to contact the guest.' },
    ],
    supportHref: '/support',
  },
};


type Draft = { text: string; file: File | null };
type PaneLayout = 'single' | 'split' | 'wide';

const views = [
  ['all', 'Inbox'],
  ['unread', 'Unread'],
  ['archived', 'Archived'],
] as const;

export default function UnifiedInboxClient({ userId, userName, userRole }: { userId: string; userName: string; userRole: string }) {
  const copyText = useTranslations();

  const config = ROLE_CONFIG[userRole] ?? ROLE_CONFIG.tenant;
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const linkedId = searchParams.get('conversationId');
  const [selectedId, setSelectedId] = useState(linkedId);
  const [query, setQuery] = useState('');
  const [serverSearch, setServerSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [view, setView] = useState<InboxView>('all');
  const [layout, setLayout] = useState<PaneLayout>();
  const [showDetails, setShowDetails] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [archiving, setArchiving] = useState(false);
  const workspace = useRef<HTMLDivElement>(null);
  const initialSelection = useRef(true);
  const wide = layout === 'wide';
  const single = !layout || layout === 'single';

  // Measure the usable space, including changes from collapsing the dashboard sidebar.
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width } = entry.contentRect;
      setLayout(width >= 1000 ? 'wide' : width >= 680 ? 'split' : 'single');
    });
    observer.observe(workspace.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (wide) setDrawerOpen(false);
  }, [wide]);

  useEffect(() => {
    const timer = window.setTimeout(() => setServerSearch(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const inbox = useConversations({ page: 1, limit: 100 });
  const search = useConversations({ page: 1, limit: 100, search: serverSearch }, !!serverSearch);
  const results = serverSearch ? search : inbox;
  const conversations: Conversation[] = results.data?.data ?? [];
  const all: Conversation[] = useMemo(() => inbox.data?.data ?? [], [inbox.data]);
  const selected = all.find((item) => item.id === selectedId) ?? conversations.find((item) => item.id === selectedId);
  const thread = useConversation(selected?.id ?? '', !!selected);
  const { mutate: markRead } = useMarkAsRead();
  const messages = useMemo(() => ([...(thread.data?.data ?? [])] as Message[]).sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  ), [thread.data]);

  useEffect(() => {
    if (!initialSelection.current || !layout || !inbox.data) return;
    initialSelection.current = false;
    const latest = all.find((item) => item.status === 'active');
    // Preview a read thread on desktop without clearing any unread badges.
    if (!single && !selectedId && latest?.unreadCount === 0) setSelectedId(latest.id);
  }, [layout, inbox.data, all, selectedId, single]);

  useEffect(() => {
    setSelectedId(linkedId);
  }, [linkedId]);

  const unreadId = selected && selected.unreadCount > 0 ? selected.id : null;
  useEffect(() => {
    if (unreadId && thread.isSuccess) markRead(unreadId);
  }, [unreadId, thread.isSuccess, markRead]);

  const { refetch: refreshInbox } = inbox;
  const { refetch: refreshMessages } = thread;
  useEffect(() => {
    const timer = window.setInterval(() => void refreshInbox(), 15_000);
    return () => window.clearInterval(timer);
  }, [refreshInbox]);

  useEffect(() => {
    if (!selected?.id) return;
    const timer = window.setInterval(() => void refreshMessages(), 8_000);
    return () => window.clearInterval(timer);
  }, [selected?.id, refreshMessages]);

  const contacts = [{ label: 'All contacts', role: 'all' }, ...config.categories];
  const filtered = conversations.filter((item) => category === 'all' ||
    item.participants?.some((p) => p.id !== userId && p.role === category) || item.participant?.role === category);
  const active = filtered.filter((item) => item.status !== 'archived');
  const byView = {
    all: active,
    unread: active.filter((item) => item.unreadCount > 0),
    archived: filtered.filter((item) => item.status === 'archived'),
  };
  const visible = byView[view];
  const hasFilter = !!query.trim() || category !== 'all';

  function selectConversation(id: string | null) {
    initialSelection.current = false;
    setSelectedId(id);
    setDrawerOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    if (id) params.set('conversationId', id);
    else params.delete('conversationId');
    router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
  }

  async function toggleArchive() {
    if (!selected || archiving) return;
    const status = selected.status === 'archived' ? 'active' : 'archived';
    setArchiving(true);
    try {
      const response = await fetch(`/api/conversations/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error('Could not update this conversation. Please retry.');
      toast({ title: status === 'archived' ? 'Conversation archived' : 'Conversation reopened' });
      await refreshInbox();
      if (serverSearch) void search.refetch();
      setView(status === 'archived' ? 'archived' : 'all');
    } catch (error) {
      toast({ title: 'Conversation unchanged', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' });
    } finally {
      setArchiving(false);
    }
  }

  const details = selected && (
    <ConversationDetailsPanel
      key={`details-${selected.id}`}
      conversation={selected}
      messages={messages}
      userId={userId}
      userRole={userRole}
      onClose={() => wide ? setShowDetails(false) : setDrawerOpen(false)}
    />
  );

  return (
    <div className={styles.workspace} ref={workspace} data-layout={layout ?? 'single'}>
      {(!single || !selectedId) && (
        <section aria-label="Conversation list" className={styles.list}>
          <header className={styles.listHeader}>
            <h1>{copyText('navigation.messages')}</h1>
            <button type="button" className={styles.compose} aria-label={copyText('dashboard.newMessage')} title={copyText('dashboard.newMessage')} onClick={() => setNewOpen(true)}>
              <SquarePen size={18} />
            </button>
          </header>
          <div className={styles.searchRow}>
            <label className={styles.searchBox}>
              <Search size={16} />
              <input aria-label="Search conversations" placeholder="Search messages" value={query} onChange={(event) => setQuery(event.target.value)} />
              {query && <button type="button" aria-label={copyText('workspace.clearSearch')} onClick={() => setQuery('')}><X size={16} /></button>}
            </label>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className={styles.filter} data-filtered={category !== 'all'} aria-label="Filter by contact role" title="Filter by contact role">
                  <SlidersHorizontal size={17} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className={styles.menu}>
                {contacts.map(({ role, label }) => (
                  <DropdownMenuItem key={role} onSelect={() => setCategory(role)}>
                    {label}{category === role && <Check className="ml-auto" size={15} />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className={styles.tabs} role="group" aria-label="Inbox views">
            {views.map(([key, label]) => (
              <button type="button" key={key} onClick={() => setView(key)} aria-pressed={view === key}>
                {label}
                {(key === 'all' || byView[key].length > 0) && <span>{byView[key].length}</span>}
              </button>
            ))}
          </div>
          {category !== 'all' && (
            <button type="button" className={styles.roleFilter} onClick={() => setCategory('all')} aria-label="Clear contact filter">
              {contacts.find((item) => item.role === category)?.label} <X size={13} />
            </button>
          )}
          <div className={styles.scroll} key={view + category + serverSearch}>
            {results.isLoading || query.trim() !== serverSearch ? (
              <div role="status" aria-label="Loading conversations" className="space-y-4 p-4">
                {[0, 1, 2].map((i) => <div key={i} className="flex animate-pulse gap-3">
                  <div className="h-11 w-11 rounded-full bg-muted" />
                  <div className="flex-1 space-y-2 py-1"><div className="h-3 w-2/3 rounded bg-muted" /><div className="h-3 rounded bg-muted" /></div>
                </div>)}
              </div>
            ) : results.isError ? (
              <div role="alert" className={styles.state}>
                <Inbox /><h2>Inbox unavailable</h2>
                <Button variant="outline" size="sm" onClick={() => void results.refetch()}>{copyText('common.retry')}</Button>
              </div>
            ) : visible.length ? visible.map((item) => {
              const name = contactName(item);
              const preview = drafts[item.id];
              const hasDraft = preview?.text.trim() || preview?.file;
              return (
                <button key={item.id} type="button" className={styles.row}
                  aria-current={item.id === selectedId ? 'true' : undefined}
                  data-unread={item.unreadCount > 0} onClick={() => selectConversation(item.id)}>
                  <Avatar name={name} src={item.participant?.avatarUrl} />
                  <span className={styles.rowText}>
                    <span className={styles.rowTitle}>
                      <strong title={name}>{name}</strong>
                      <time>{formatListTime(item.lastMessageAt)}</time>
                    </span>
                    <span className={styles.rowProperty}>
                      <House size={12} /><span>{propertyTitle(item) || roleName(item.participant?.role)}</span>
                    </span>
                    <span className={styles.preview}>
                      <span>{hasDraft ? <><em>{copyText('common.draft')}</em> {preview.text || preview.file?.name}</> : <>
                        {item.lastMessageSenderId === userId && 'You · '}{item.lastMessage || copyText('common.noMessagesYet')}
                      </>}</span>
                      {item.unreadCount > 0 && <b aria-label={`${item.unreadCount} unread`}>{item.unreadCount}</b>}
                    </span>
                  </span>
                </button>
              );
            }) : (
              <div className={styles.state}>
                <Inbox />
                <h2>{hasFilter ? copyText('operations.noMatches') : view === 'unread' ? copyText('operations.allCaughtUp') : view === 'archived' ? 'No archived chats' : copyText('common.noMessagesYet')}</h2>
                {hasFilter ? <button type="button" onClick={() => { setCategory('all'); setQuery(''); }}>{copyText('common.clearFilters')}</button>
                  : view === 'all' && <button type="button" onClick={() => setNewOpen(true)}>Start a conversation</button>}
              </div>
            )}
          </div>
          <Link href={config.supportHref} className={styles.support}>
            <LifeBuoy size={17} /> {copyText('common.contactSupport')} <ArrowUpRight size={15} className="ml-auto" />
          </Link>
        </section>
      )}

      {selected ? (
        <MessageThread
          key={`thread-${selected.id}`}
          conversation={selected}
          messages={messages}
          loading={thread.isLoading}
          error={thread.isError}
          retry={() => void refreshMessages()}
          sender={{ id: userId, fullName: userName, role: userRole }}
          draft={drafts[selected.id] ?? { text: '', file: null }}
          onDraftChange={(draft) => setDrafts((prev) => ({ ...prev, [selected.id]: draft }))}
          onBack={single ? () => selectConversation(null) : undefined}
          onArchive={() => void toggleArchive()}
          archiving={archiving}
          detailsOpen={wide ? showDetails : drawerOpen}
          toggleDetails={() => wide ? setShowDetails(!showDetails) : setDrawerOpen(true)}
        />
      ) : (!single || selectedId) && (
        <section className={cn(styles.thread, styles.state)}>
          <span className={styles.emptyIcon}><MessageCircle size={34} /></span>
          <h2>{inbox.isLoading ? 'Loading messages…' : selectedId ? 'Conversation unavailable' : 'Your conversations'}</h2>
          {!inbox.isLoading && (selectedId
            ? <button type="button" onClick={() => selectConversation(null)}>Back to inbox</button>
            : <p>{all.length ? 'Select a conversation to read and reply.' : 'Start a conversation from a property or reservation.'}</p>)}
        </section>
      )}

      {wide && showDetails && details}
      {!wide && selected && (
        <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
          <DialogContent showCloseButton={false} className={styles.drawer} aria-describedby={undefined}>
            <DialogTitle className="sr-only">{copyText('workflow.conversation')}</DialogTitle>
            {details}
          </DialogContent>
        </Dialog>
      )}

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{copyText('dashboard.newMessage')}</DialogTitle>
            <DialogDescription>Choose a property or record to find the right contact.</DialogDescription>
          </DialogHeader>
          <div className="divide-y divide-border">
            {config.startLinks.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setNewOpen(false)} className={styles.startLink}>
                <span><strong>{item.label}</strong><span>{item.detail}</span></span>
                <ChevronRight size={17} />
              </Link>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
