'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Archive,
  ArchiveRestore,
  Building2,
  CalendarClock,
  CheckCheck,
  ChevronRight,
  CircleHelp,
  Copy,
  ExternalLink,
  FileText,
  Inbox,
  LifeBuoy,
  Mail,
  MessageSquareText,
  Paperclip,
  PanelRightClose,
  PanelRightOpen,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useConversations, useConversation, useConversationDetails, useMarkAsRead, useSendMessage } from '@/hooks/useMessages';

type Participant = {
  id: string;
  fullName: string | null;
  avatarUrl?: string | null;
  role: string | null;
  email?: string | null;
  phone?: string | null;
};

type Conversation = {
  id: string;
  subject: string | null;
  listingId: string | null;
  propertyId: string | null;
  orgId: string | null;
  lastMessage: string | null;
  lastMessageAt: string | null;
  lastMessageSenderId?: string | null;
  unreadCount: number;
  status: string;
  createdAt: string;
  updatedAt: string;
  propertyName: string | null;
  booking?: { id: string; status: string; checkIn: string; checkOut: string } | null;
  participant: Participant | null;
  participants?: Participant[];
  listing?: {
    id?: string | null;
    title?: string | null;
    area?: string | null;
    state?: string | null;
    listingType?: string | null;
    images?: Array<{ url: string }>;
  } | null;
};

type Message = {
  id: string;
  content: string;
  createdAt: string;
  isRead: boolean;
  readAt?: string | null;
  senderId: string;
  attachmentUrl?: string | null;
  attachmentType?: string | null;
  sender: Participant;
};

type SidebarFile = {
  id: string;
  label: string;
  attachmentType: string | null;
  attachmentUrl: string | null;
  createdAt: string;
  senderName: string | null;
};

type InboxView = 'all' | 'unread' | 'awaiting' | 'archived';

const ROLE_CONFIG: Record<string, {
  subtitle: string;
  categories: Array<{ label: string; role: string }>;
  startLinks: Array<{ label: string; href: string; detail: string }>;
  supportHref: string;
}> = {
  tenant: {
    subtitle: 'Keep property, tenancy, and reservation conversations together.',
    categories: [{ label: 'Landlords', role: 'landlord' }, { label: 'Property managers', role: 'estate_manager' }, { label: 'Agents', role: 'agent' }],
    startLinks: [
      { label: 'Browse properties', href: '/listings', detail: 'Message the contact on a listing.' },
      { label: 'Short-let reservations', href: '/dashboard/tenant/reservations', detail: 'Open a reservation to contact its host.' },
      { label: 'Maintenance requests', href: '/dashboard/tenant/maintenance', detail: 'Follow up on a property issue.' },
    ],
    supportHref: '/dashboard/tenant/support',
  },
  landlord: {
    subtitle: 'Coordinate tenants, appointed agents, and property operations.',
    categories: [{ label: 'Tenants', role: 'tenant' }, { label: 'Agents', role: 'agent' }, { label: 'Estate managers', role: 'estate_manager' }],
    startLinks: [
      { label: 'Tenants', href: '/dashboard/landlord/tenants', detail: 'Open a tenant record to continue the conversation.' },
      { label: 'My properties', href: '/dashboard/landlord/properties', detail: 'Start from the property connected to the discussion.' },
      { label: 'Short-let management', href: '/dashboard/landlord/short-let', detail: 'Coordinate guest and stay operations.' },
    ],
    supportHref: '/support',
  },
  agent: {
    subtitle: 'Manage client enquiries, listing conversations, and follow-ups.',
    categories: [{ label: 'Tenants', role: 'tenant' }, { label: 'Landlords', role: 'landlord' }, { label: 'Estate managers', role: 'estate_manager' }],
    startLinks: [
      { label: 'Leads & enquiries', href: '/dashboard/agent/leads', detail: 'Open a lead to respond in its property context.' },
      { label: 'My listings', href: '/dashboard/agent/listings', detail: 'Continue a listing enquiry or viewing discussion.' },
      { label: 'Reservations', href: '/dashboard/agent/short-let/reservations', detail: 'Coordinate a guest stay.' },
    ],
    supportHref: '/support',
  },
  estate_manager: {
    subtitle: 'Coordinate authorised portfolio conversations and property operations.',
    categories: [{ label: 'Tenants', role: 'tenant' }, { label: 'Landlords', role: 'landlord' }, { label: 'Agents', role: 'agent' }],
    startLinks: [
      { label: 'Tenants', href: '/dashboard/estate-manager/tenants', detail: 'Open a tenant record in your managed portfolio.' },
      { label: 'Maintenance', href: '/dashboard/estate-manager/maintenance', detail: 'Coordinate an issue with its property context.' },
      { label: 'Short-let reservations', href: '/dashboard/estate-manager/shortlets/reservations', detail: 'Open a reservation to contact the guest.' },
    ],
    supportHref: '/support',
  },
};

function initials(name: string | null | undefined) {
  return name?.trim().split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'PB';
}

function roleName(role: string | null | undefined) {
  if (!role) return 'Contact';
  const names: Record<string, string> = { estate_manager: 'Estate manager', agent: 'Agent', landlord: 'Landlord', tenant: 'Tenant', admin: 'Support' };
  return names[role] ?? role.replace(/_/g, ' ');
}

function formatListTime(value: string | null | undefined) {
  if (!value) return '';
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' });
  const days = (today.getTime() - date.getTime()) / 86_400_000;
  if (days < 7) return date.toLocaleDateString('en-NG', { weekday: 'short' });
  return date.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
}

function formatMessageTime(value: string) {
  return new Date(value).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' });
}

function formatDetailDate(value: string | null | undefined) {
  if (!value) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' });
}

function formatNaira(value: string | null | undefined) {
  if (!value || !Number.isFinite(Number(value))) return null;
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(Number(value));
}

function humanize(value: string) {
  return value.toLowerCase().replace(/_/g, ' ');
}

function attachmentLabel(type: string | null | undefined) {
  if (type === 'image') return 'Image';
  if (type === 'video') return 'Video';
  if (type === 'document') return 'Document';
  return 'File';
}

function formatDate(value: string) {
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return 'Today';
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-NG', { weekday: 'long', month: 'long', day: 'numeric' });
}

function Avatar({ name, src, size = 'md' }: { name: string | null | undefined; src?: string | null; size?: 'sm' | 'md' | 'lg' }) {
  const dimensions = size === 'sm' ? 'h-9 w-9 text-[11px]' : size === 'lg' ? 'h-11 w-11 text-sm' : 'h-10 w-10 text-xs';
  return src ? (
    <img src={src} alt={name || 'Conversation participant'} className={cn(dimensions, 'shrink-0 rounded-xl object-cover')} />
  ) : (
    <span className={cn(dimensions, 'inline-flex shrink-0 items-center justify-center rounded-xl bg-primary/10 font-semibold text-primary')} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export default function UnifiedInboxClient({ userId, userName, userRole }: { userId: string; userName: string; userRole: string }) {
  const config = ROLE_CONFIG[userRole] ?? ROLE_CONFIG.tenant;
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialConversationId = searchParams.get('conversationId');
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId);
  const [query, setQuery] = useState('');
  const [serverSearch, setServerSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [view, setView] = useState<InboxView>('all');
  const [detailsPreference, setDetailsPreference] = useState<boolean | null>(null);
  const [isWideScreen, setIsWideScreen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [attachmentDrafts, setAttachmentDrafts] = useState<Record<string, File>>({});
  const [attachmentSending, setAttachmentSending] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1280px)');
    const sync = () => setIsWideScreen(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const detailsVisible = detailsPreference ?? isWideScreen;

  useEffect(() => {
    const timeout = window.setTimeout(() => setServerSearch(query.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [query]);

  const { data: conversationsData, isLoading, isError, refetch: refetchConversations } = useConversations({ page: 1, limit: 100, search: serverSearch || undefined });
  const conversations: Conversation[] = useMemo(() => {
    const source = Array.isArray((conversationsData as { data?: unknown[] } | undefined)?.data)
      ? (conversationsData as { data: Conversation[] }).data
      : [];
    return [...source].sort((a, b) => new Date(b.lastMessageAt || b.updatedAt).getTime() - new Date(a.lastMessageAt || a.updatedAt).getTime());
  }, [conversationsData]);

  const selectedConversation = conversations.find((conversation) => conversation.id === selectedId) ?? null;
  const { data: messagesData, isLoading: messagesLoading, isError: messagesError, refetch: refetchMessages } = useConversation(selectedId || '', !!selectedId);
  const { data: conversationDetails, isLoading: detailsLoading, isError: detailsError, refetch: refetchDetails } = useConversationDetails(selectedId || '', !!selectedId);
  const messages: Message[] = useMemo(() => {
    const source = Array.isArray((messagesData as { data?: unknown[] } | undefined)?.data)
      ? (messagesData as { data: Message[] }).data
      : [];
    return [...source].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [messagesData]);
  const sharedFiles = useMemo(() => messages.filter((message) => !!message.attachmentUrl).slice(-8).reverse(), [messages]);
  const sidebarFiles = useMemo(() => {
    const byId = new Map<string, SidebarFile>();
    for (const file of conversationDetails?.sharedFiles ?? []) byId.set(file.id, file);
    for (const message of sharedFiles) {
      if (!message.attachmentUrl) continue;
      byId.set(message.id, {
        id: message.id,
        label: message.content.trim() || `${attachmentLabel(message.attachmentType)} shared`,
        attachmentType: message.attachmentType ?? null,
        attachmentUrl: message.attachmentUrl,
        createdAt: message.createdAt,
        senderName: message.sender.fullName,
      });
    }
    return Array.from(byId.values()).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 8);
  }, [conversationDetails?.sharedFiles, sharedFiles]);
  const sendMessage = useSendMessage(selectedId || '', { id: userId, fullName: userName, role: userRole });
  const markAsRead = useMarkAsRead();

  useEffect(() => {
    const refresh = window.setInterval(() => { void refetchConversations(); }, 15_000);
    return () => window.clearInterval(refresh);
  }, [refetchConversations]);

  useEffect(() => {
    if (!selectedId) return;
    void refetchMessages();
    markAsRead.mutate(selectedId);
    const refresh = window.setInterval(() => { void refetchMessages(); }, 8_000);
    return () => window.clearInterval(refresh);
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    setDraft(drafts[selectedId] ?? '');
  // Drafts are intentionally restored only when the selected conversation changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  useEffect(() => {
    if (selectedId && conversations.length && !conversations.some((conversation) => conversation.id === selectedId)) {
      setSelectedId(null);
    }
  }, [conversations, selectedId]);

  const visibleConversations = useMemo(() => {
    const search = query.trim().toLowerCase();
    return conversations.filter((conversation) => {
      if (view === 'archived' && conversation.status !== 'archived') return false;
      if (view !== 'archived' && conversation.status === 'archived') return false;
      if (view === 'unread' && conversation.unreadCount <= 0) return false;
      if (view === 'awaiting' && (!conversation.lastMessageSenderId || conversation.lastMessageSenderId === userId)) return false;
      if (category !== 'all' && !conversation.participants?.some((participant) => participant.role === category && participant.id !== userId)) return false;
      if (!search) return true;
      const haystack = [
        conversation.participant?.fullName,
        conversation.participant?.role,
        conversation.subject,
        conversation.propertyName,
        conversation.listing?.title,
        conversation.listing?.area,
        conversation.listing?.state,
        conversation.lastMessage,
        conversation.booking?.id,
        ...(conversation.participants ?? []).map((participant) => `${participant.fullName ?? ''} ${participant.role ?? ''}`),
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(search);
    });
  }, [category, conversations, query, userId, view]);

  const counts = useMemo(() => {
    const active = conversations.filter((conversation) => conversation.status !== 'archived');
    return {
      total: active.length,
      unread: active.filter((conversation) => conversation.unreadCount > 0).length,
      awaiting: active.filter((conversation) => conversation.lastMessageSenderId && conversation.lastMessageSenderId !== userId).length,
      archived: conversations.filter((conversation) => conversation.status === 'archived').length,
    };
  }, [conversations, userId]);

  function selectConversation(id: string) {
    if (selectedId) setDrafts((current) => ({ ...current, [selectedId]: draft }));
    setSelectedId(id);
    setDraft(drafts[id] ?? '');
    setAttachmentFile(attachmentDrafts[id] ?? null);
    const params = new URLSearchParams(searchParams.toString());
    params.set('conversationId', id);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  function closeConversation() {
    if (selectedId) setDrafts((current) => ({ ...current, [selectedId]: draft }));
    setSelectedId(null);
    setAttachmentFile(null);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('conversationId');
    const queryString = params.toString();
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, { scroll: false });
  }

  async function handleSend() {
    const content = draft.trim();
    if ((!content && !attachmentFile) || !selectedId || sendMessage.isPending || attachmentSending || selectedConversation?.status !== 'active') return;
    try {
      if (attachmentFile) {
        setAttachmentSending(true);
        const formData = new FormData();
        formData.set('file', attachmentFile);
        formData.set('content', content);
        const response = await fetch(`/api/conversations/${selectedId}/attachments`, { method: 'POST', body: formData });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body?.error || 'The attachment could not be sent. Please retry.');
        setAttachmentFile(null);
        setAttachmentDrafts((current) => { const next = { ...current }; delete next[selectedId]; return next; });
      } else {
        await sendMessage.mutateAsync({ content });
      }
      setDraft('');
      setDrafts((current) => ({ ...current, [selectedId]: '' }));
      void refetchConversations();
      void refetchMessages();
      void refetchDetails();
    } catch (error) {
      toast({ title: 'Message not sent', description: error instanceof Error ? error.message : 'Check your connection and try again.', variant: 'destructive' });
    } finally {
      setAttachmentSending(false);
    }
  }

  async function toggleArchive() {
    if (!selectedConversation) return;
    const status = selectedConversation.status === 'archived' ? 'active' : 'archived';
    try {
      const response = await fetch(`/api/conversations/${selectedConversation.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.error || 'Could not update this conversation.');
      toast({ title: status === 'archived' ? 'Conversation archived' : 'Conversation reopened' });
      await refetchConversations();
      if (status === 'archived') closeConversation();
    } catch (error) {
      toast({ title: 'Conversation unchanged', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' });
    }
  }

  async function copyConversationLink() {
    if (!selectedConversation) return;
    try {
      const url = new URL(pathname, window.location.origin);
      searchParams.forEach((value, key) => url.searchParams.set(key, value));
      url.searchParams.set('conversationId', selectedConversation.id);
      await navigator.clipboard.writeText(url.toString());
      toast({ title: 'Conversation link copied' });
    } catch {
      toast({ title: 'Could not copy the conversation link', variant: 'destructive' });
    }
  }

  const participantName = selectedConversation?.participant?.fullName || selectedConversation?.subject || 'Conversation';
  const sidebarContacts: Participant[] = selectedConversation
    ? (conversationDetails?.contacts.length ? conversationDetails.contacts : selectedConversation.participants ?? (selectedConversation.participant ? [selectedConversation.participant] : []))
        .filter((participant) => participant.id !== userId)
    : [];
  const importantDates = selectedConversation ? [
    { label: 'Conversation started', value: conversationDetails?.dates.createdAt ?? selectedConversation.createdAt },
    { label: 'Last activity', value: conversationDetails?.dates.lastActivityAt ?? selectedConversation.lastMessageAt ?? selectedConversation.updatedAt },
    { label: 'Reservation check-in', value: conversationDetails?.reservation?.checkIn ?? null },
    { label: 'Reservation check-out', value: conversationDetails?.reservation?.checkOut ?? null },
    { label: 'Tenancy starts', value: conversationDetails?.tenancy?.startDate ?? null },
    { label: 'Tenancy ends', value: conversationDetails?.tenancy?.endDate ?? null },
    { label: 'Tenancy agreement created', value: conversationDetails?.tenancy?.createdAt ?? null },
    { label: 'Unit lease starts', value: conversationDetails?.unit?.leaseStartDate ?? null },
    { label: 'Unit lease ends', value: conversationDetails?.unit?.leaseEndDate ?? null },
    { label: 'Application submitted', value: conversationDetails?.dates.applicationCreatedAt ?? null },
    { label: 'Inspection', value: conversationDetails?.dates.inspectionDate ?? null },
    { label: 'Maintenance appointment', value: conversationDetails?.dates.maintenanceAppointmentAt ?? null },
  ].filter((item) => !!item.value) : [];
  const categories = [{ label: 'All contacts', value: 'all' }, ...config.categories.map((item) => ({ label: item.label, value: item.role }))];

  return (
    <main className="mx-auto flex w-full max-w-[1600px] min-w-0 flex-col gap-5 pb-5" id="main-content">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
            <Link href={`/dashboard/${userRole}`} className="transition-colors hover:text-foreground">Dashboard</Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <span>Communications</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Inbox className="h-5 w-5" /></span>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">Unified inbox</h1>
              <p className="mt-0.5 text-sm text-muted-foreground">{config.subtitle}</p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" className="bg-background" onClick={() => setNewOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Start a conversation
          </Button>
          <Button variant="ghost" className="text-muted-foreground" asChild>
            <Link href={config.supportHref}><LifeBuoy className="mr-2 h-4 w-4" /> Support</Link>
          </Button>
        </div>
      </div>

      <section aria-label="Inbox overview" className="grid grid-cols-1 overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-3">
        <Metric label="Conversations" value={counts.total} detail="In your authorised inbox" icon={<MessageSquareText className="h-4 w-4" />} />
        <Metric label="Unread" value={counts.unread} detail="Needs your attention" icon={<Inbox className="h-4 w-4" />} />
        <Metric label="Awaiting your reply" value={counts.awaiting} detail="Last message came from a contact" icon={<CalendarClock className="h-4 w-4" />} />
      </section>

      <section aria-label="Messaging workspace" className="relative flex h-[min(760px,calc(100dvh-300px))] min-h-[560px] min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <aside className={cn('flex w-full shrink-0 flex-col border-r border-border bg-muted/20 md:w-[330px] xl:w-[350px]', selectedId && 'hidden md:flex')} aria-label="Conversation list">
          <div className="space-y-3 border-b border-border bg-card p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search people, property, or messages" className="h-10 bg-background pl-9" />
            </div>
            <div className="flex gap-1 overflow-x-auto pb-0.5" role="tablist" aria-label="Inbox views">
              {([
                ['all', 'All', counts.total],
                ['unread', 'Unread', counts.unread],
                ['awaiting', 'Awaiting reply', counts.awaiting],
                ['archived', 'Archived', counts.archived],
              ] as Array<[InboxView, string, number]>).map(([value, label, count]) => (
                <button key={value} type="button" role="tab" aria-selected={view === value} onClick={() => setView(value)} className={cn('whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', view === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
                  {label}<span className={cn('ml-1.5 tabular-nums', view === value ? 'text-primary-foreground/75' : 'text-muted-foreground/70')}>{count}</span>
                </button>
              ))}
            </div>
            <div className="flex gap-1.5 overflow-x-auto" aria-label="Filter by contact role">
              {categories.map((item) => (
                <button key={item.value} type="button" onClick={() => setCategory(item.value)} className={cn('whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors', category === item.value ? 'border-primary/30 bg-primary/5 text-primary' : 'border-transparent text-muted-foreground hover:border-border hover:bg-muted')}>
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="space-y-1 p-3" aria-label="Loading conversations">
                {[0, 1, 2, 3, 4].map((item) => <div key={item} className="flex animate-pulse gap-3 rounded-lg p-3"><div className="h-10 w-10 rounded-xl bg-muted" /><div className="flex-1 space-y-2 pt-1"><div className="h-3 w-2/3 rounded bg-muted" /><div className="h-3 w-full rounded bg-muted/70" /></div></div>)}
              </div>
            ) : isError ? (
              <StateMessage title="Inbox couldn't load" detail="Your conversations are still protected. Check your connection and retry." action={<Button size="sm" variant="outline" onClick={() => void refetchConversations()}>Retry</Button>} />
            ) : visibleConversations.length ? (
              <div className="divide-y divide-border/70">
                {visibleConversations.map((conversation) => {
                  const active = conversation.id === selectedId;
                  const contact = conversation.participant;
                  const contactLabel = contact?.fullName || conversation.subject || 'Conversation';
                  return (
                    <button key={conversation.id} type="button" onClick={() => selectConversation(conversation.id)} className={cn('relative flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', active && 'bg-primary/[0.045]')}>
                      {active && <span className="absolute inset-y-0 left-0 w-[3px] bg-primary" />}
                      <Avatar name={contactLabel} src={contact?.avatarUrl} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className={cn('truncate text-sm', conversation.unreadCount ? 'font-semibold text-foreground' : 'font-medium text-foreground/90')}>{contactLabel}</span>
                          <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{formatListTime(conversation.lastMessageAt)}</span>
                        </span>
                        <span className="mt-1 flex min-w-0 items-center gap-1.5">
                          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{roleName(contact?.role)}</span>
                          {(conversation.propertyName || conversation.listing?.title) && <span className="truncate text-[11px] text-muted-foreground">{conversation.propertyName || conversation.listing?.title}</span>}
                        </span>
                        <span className="mt-1.5 block truncate text-xs text-muted-foreground">{conversation.lastMessage || conversation.subject || 'No messages yet'}</span>
                      </span>
                      {conversation.unreadCount > 0 && <span className="mt-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">{conversation.unreadCount}</span>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <StateMessage title={query ? 'No matching conversations' : emptyTitle(view)} detail={query ? 'Try another name, property, or phrase.' : emptyDetail(view)} action={!query && view === 'all' ? <Button variant="outline" size="sm" onClick={() => setNewOpen(true)}>Find a contact</Button> : undefined} />
            )}
          </div>
          <div className="flex items-center gap-2 border-t border-border bg-card px-4 py-3 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" /> Conversations are scoped to your account and property relationships.
          </div>
        </aside>

        <section className={cn('flex min-w-0 flex-1 flex-col', !selectedId && 'hidden md:flex')} aria-label="Conversation thread">
          {selectedConversation ? (
            <>
              <header className="flex min-h-[72px] items-center justify-between gap-3 border-b border-border px-3 py-3 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 md:hidden" onClick={closeConversation} aria-label="Back to inbox"><ArrowLeft className="h-4 w-4" /></Button>
                  <Avatar name={participantName} src={selectedConversation.participant?.avatarUrl} size="lg" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-foreground sm:text-base">{participantName}</h2>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{roleName(selectedConversation.participant?.role)}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{selectedConversation.subject || selectedConversation.propertyName || selectedConversation.listing?.title || 'Direct conversation'}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {selectedConversation.listingId && <Button variant="ghost" size="icon" className="hidden h-9 w-9 sm:inline-flex" asChild><Link href={`/listings/${selectedConversation.listingId}`} aria-label="Open property listing"><Building2 className="h-4 w-4" /></Link></Button>}
                  <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => void toggleArchive()} aria-label={selectedConversation.status === 'archived' ? 'Reopen conversation' : 'Archive conversation'} title={selectedConversation.status === 'archived' ? 'Reopen conversation' : 'Archive conversation'}>
                    {selectedConversation.status === 'archived' ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                  </Button>
                  <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setDetailsPreference(!detailsVisible)} aria-label={detailsVisible ? 'Hide conversation details' : 'Show conversation details'} aria-expanded={detailsVisible} aria-controls="conversation-details-panel">
                    {detailsVisible ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
                  </Button>
                </div>
              </header>

              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-muted/10 px-3 py-5 sm:px-6">
                {messagesLoading ? (
                  <div className="mt-auto space-y-4" aria-label="Loading messages"><div className="h-12 w-2/3 animate-pulse rounded-xl bg-muted" /><div className="ml-auto h-12 w-1/2 animate-pulse rounded-xl bg-primary/10" /><div className="h-16 w-3/4 animate-pulse rounded-xl bg-muted" /></div>
                ) : messagesError ? (
                  <StateMessage title="Messages couldn't load" detail="Try again to reload this conversation." action={<Button size="sm" variant="outline" onClick={() => void refetchMessages()}>Retry</Button>} />
                ) : messages.length ? (
                  <div className="mt-auto flex flex-col gap-4">
                    {messages.map((message, index) => {
                      const own = message.senderId === userId;
                      const previous = messages[index - 1];
                      const showDate = !previous || new Date(previous.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
                      return (
                        <div key={message.id}>
                          {showDate && <div className="mb-4 flex justify-center"><span className="rounded-md border border-border bg-card px-2.5 py-1 text-[10px] font-medium text-muted-foreground">{formatDate(message.createdAt)}</span></div>}
                          <div className={cn('flex items-end gap-2.5', own && 'justify-end')}>
                            {!own && <Avatar name={message.sender?.fullName} src={message.sender?.avatarUrl} size="sm" />}
                            <div className={cn('flex max-w-[min(82%,42rem)] flex-col gap-1', own && 'items-end')}>
                              {!own && <span className="px-1 text-[11px] font-medium text-muted-foreground">{message.sender?.fullName || 'Participant'}</span>}
                              <div className={cn('rounded-2xl px-3.5 py-2.5 text-sm leading-6 shadow-sm', own ? 'rounded-br-md bg-primary text-primary-foreground' : 'rounded-bl-md border border-border bg-card text-foreground')}>
                                {message.content && <p className="whitespace-pre-wrap break-words">{message.content}</p>}
                                {message.attachmentUrl && (
                                  message.attachmentType === 'image' ? (
                                    <a href={message.attachmentUrl} target="_blank" rel="noreferrer" className="mt-2 block overflow-hidden rounded-lg">
                                      <img src={message.attachmentUrl} alt="Shared image" className="max-h-72 max-w-full object-cover" />
                                    </a>
                                  ) : (
                                    <a href={message.attachmentUrl} target="_blank" rel="noreferrer" className={cn('mt-2 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium', own ? 'border-white/20 bg-white/10 text-primary-foreground' : 'border-border bg-muted/50 text-foreground')}>
                                      <FileText className="h-4 w-4 shrink-0" /> Open attachment
                                    </a>
                                  )
                                )}
                              </div>
                              <span className="flex items-center gap-1 px-1 text-[10px] tabular-nums text-muted-foreground">{formatMessageTime(message.createdAt)}{own && message.isRead && <><span>·</span><CheckCheck className="h-3 w-3 text-primary" /><span>Read</span></>}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <StateMessage title="Start the conversation" detail="Send a message to keep this property discussion moving." />
                )}
              </div>

              <form className="shrink-0 border-t border-border bg-card p-3 sm:p-4" onSubmit={(event) => { event.preventDefault(); void handleSend(); }}>
                <div className="rounded-xl border border-border bg-background p-2 shadow-sm focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10">
                  {attachmentFile && <div className="mb-2 flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-2.5 py-2 text-xs"><span className="min-w-0 truncate">{attachmentFile.name} <span className="text-muted-foreground">· {(attachmentFile.size / (1024 * 1024)).toFixed(1)} MB</span></span><button type="button" onClick={() => { setAttachmentFile(null); if (selectedId) setAttachmentDrafts((current) => { const next = { ...current }; delete next[selectedId]; return next; }); }} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Remove attachment"><X className="h-3.5 w-3.5" /></button></div>}
                  <textarea value={draft} onChange={(event) => { setDraft(event.target.value); if (selectedId) setDrafts((current) => ({ ...current, [selectedId]: event.target.value })); }} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void handleSend(); } }} rows={2} maxLength={5000} disabled={selectedConversation.status !== 'active'} placeholder={selectedConversation.status === 'active' ? `Write to ${participantName}…` : 'Reopen this conversation to send a message'} className="max-h-36 min-h-12 w-full resize-y bg-transparent px-2 py-1.5 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60" aria-label="Message" />
                  <div className="flex items-center justify-between gap-2 px-1 pb-0.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <label htmlFor={`message-attachment-${selectedId}`} className={cn('inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground', (selectedConversation.status !== 'active' || attachmentSending) && 'pointer-events-none opacity-40')} title="Attach an image, document, or video">
                        <Paperclip className="h-4 w-4" /><span className="sr-only">Attach a file</span>
                      </label>
                      <input id={`message-attachment-${selectedId}`} type="file" accept="image/jpeg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,video/mp4,video/webm" className="sr-only" disabled={selectedConversation.status !== 'active' || attachmentSending} onChange={(event) => { const file = event.target.files?.[0] ?? null; setAttachmentFile(file); if (selectedId) setAttachmentDrafts((current) => file ? { ...current, [selectedId]: file } : current); event.target.value = ''; }} />
                      <span className="truncate text-[10px] text-muted-foreground">{selectedConversation.status === 'archived' ? 'This conversation is archived' : 'Enter to send · Shift + Enter for a new line'}</span>
                    </div>
                    <Button type="submit" size="sm" disabled={(!draft.trim() && !attachmentFile) || sendMessage.isPending || attachmentSending || selectedConversation.status !== 'active'} className="h-8 px-3">
                      <Send className="mr-1.5 h-3.5 w-3.5" />{sendMessage.isPending || attachmentSending ? 'Sending' : 'Send'}
                    </Button>
                  </div>
                </div>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <span className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><MessageSquareText className="h-6 w-6" /></span>
              <h2 className="text-base font-semibold text-foreground">Choose a conversation</h2>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">Select a thread to read the history, see its property context, and reply.</p>
            </div>
          )}
        </section>

        {selectedConversation && (
          <aside
            className={cn(
              'absolute inset-y-0 right-0 z-20 w-[min(320px,90vw)] flex-col border-l border-border bg-card shadow-xl xl:static xl:z-auto xl:w-[300px] xl:shrink-0 xl:shadow-none',
              detailsPreference === null ? 'hidden xl:flex' : detailsPreference ? 'flex' : 'hidden',
            )}
            aria-label="Conversation details"
            id="conversation-details-panel"
          >
            <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-border px-4">
              <div><p className="text-sm font-semibold">Conversation details</p><p className="text-xs text-muted-foreground">Context for this thread</p></div>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDetailsPreference(false)} aria-label="Close details"><PanelRightClose className="h-4 w-4" /></Button>
            </div>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
              {detailsError && <div className="rounded-md bg-destructive/10 p-3 text-xs text-destructive" role="alert"><p>Some conversation context could not load.</p><Button size="sm" variant="outline" className="mt-2 h-7 border-destructive/30 text-destructive" onClick={() => void refetchDetails()}>Retry</Button></div>}

              <DetailSection title="Contact information">
                {detailsLoading && !conversationDetails ? <DetailSkeleton /> : sidebarContacts.length ? (
                  <div className="space-y-3">
                    {sidebarContacts.map((contact) => (
                      <div key={contact.id} className="flex min-w-0 gap-3">
                        <Avatar name={contact.fullName} src={contact.avatarUrl} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{contact.fullName || 'Contact'}</p>
                          <p className="text-xs capitalize text-muted-foreground">{roleName(contact.role)}</p>
                          {contact.email && <a href={`mailto:${contact.email}`} className="mt-1 flex min-w-0 items-center gap-1.5 truncate text-xs text-primary hover:underline"><Mail className="h-3 w-3 shrink-0" /><span className="truncate">{contact.email}</span></a>}
                          {contact.phone && <a href={`tel:${contact.phone}`} className="mt-1 flex items-center gap-1.5 text-xs text-primary hover:underline"><Phone className="h-3 w-3 shrink-0" />{contact.phone}</a>}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : <DetailEmpty>No contact details are available.</DetailEmpty>}
              </DetailSection>

              <DetailSection title="Property">
                {detailsLoading && !conversationDetails ? <DetailSkeleton /> : conversationDetails?.property || conversationDetails?.listing || selectedConversation.propertyName ? (
                  <div className="space-y-1.5">
                    <p className="text-sm font-medium">{conversationDetails?.property?.name || conversationDetails?.listing?.title || selectedConversation.propertyName || 'Property'}</p>
                    {conversationDetails?.listing && <p className="text-xs text-muted-foreground">{[conversationDetails.listing.area, conversationDetails.listing.city, conversationDetails.listing.state].filter(Boolean).join(', ')}</p>}
                    {conversationDetails?.property && <p className="text-xs leading-5 text-muted-foreground">{[conversationDetails.property.address, conversationDetails.property.city, conversationDetails.property.state].filter(Boolean).join(', ')}</p>}
                    {conversationDetails?.listing && <p className="text-xs capitalize text-muted-foreground">{humanize(conversationDetails.listing.listingType)}{conversationDetails.listing.price ? ` · ${formatNaira(conversationDetails.listing.price)}${conversationDetails.listing.pricePeriod ? ` / ${humanize(conversationDetails.listing.pricePeriod)}` : ''}` : ''}</p>}
                    {conversationDetails?.listing?.id && <Link className="mt-2 inline-flex items-center text-xs font-medium text-primary hover:underline" href={`/listings/${conversationDetails.listing.id}`}>Open listing<ExternalLink className="ml-1.5 h-3 w-3" /></Link>}
                  </div>
                ) : <DetailEmpty>No property is linked to this conversation.</DetailEmpty>}
              </DetailSection>

              <DetailSection title="Unit">
                {detailsLoading && !conversationDetails ? <DetailSkeleton /> : conversationDetails?.unit ? (
                  <div className="space-y-1.5">
                    <p className="text-sm font-medium">{conversationDetails.unit.name}</p>
                    <p className="text-xs capitalize text-muted-foreground">{humanize(conversationDetails.unit.category)} · {humanize(conversationDetails.unit.status)}</p>
                    {(conversationDetails.unit.bedrooms !== null || conversationDetails.unit.bathrooms !== null) && <p className="text-xs text-muted-foreground">{conversationDetails.unit.bedrooms ?? '—'} bedrooms · {conversationDetails.unit.bathrooms ?? '—'} bathrooms</p>}
                  </div>
                ) : <DetailEmpty>No unit is linked to this conversation.</DetailEmpty>}
              </DetailSection>

              <DetailSection title="Tenancy or reservation">
                {detailsLoading && !conversationDetails ? <DetailSkeleton /> : conversationDetails?.reservation || conversationDetails?.tenancy ? (
                  <div className="space-y-4">
                    {conversationDetails.reservation && <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2"><p className="break-all text-xs font-semibold">Reservation · {conversationDetails.reservation.id}</p><span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] capitalize text-primary">{humanize(conversationDetails.reservation.status)}</span></div>
                      <p className="text-xs text-muted-foreground">Payment · {humanize(conversationDetails.reservation.paymentStatus)}</p>
                      <DetailRows rows={[
                        ['Check-in', formatDetailDate(conversationDetails.reservation.checkIn)],
                        ['Check-out', formatDetailDate(conversationDetails.reservation.checkOut)],
                        ['Stay', `${conversationDetails.reservation.nights} nights`],
                        ['Total', formatNaira(conversationDetails.reservation.totalPrice)],
                      ]} />
                      {userRole === 'tenant' && <Link href={`/dashboard/tenant/reservations/${conversationDetails.reservation.id}`} className="inline-flex items-center text-xs font-medium text-primary hover:underline">Open reservation<ExternalLink className="ml-1.5 h-3 w-3" /></Link>}
                    </div>}
                    {conversationDetails.tenancy && <div className={cn('space-y-2', conversationDetails.reservation && 'border-t border-border pt-3')}>
                      <div className="flex items-start justify-between gap-2"><p className="text-xs font-semibold capitalize">{humanize(conversationDetails.tenancy.type)} agreement</p><span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] capitalize text-muted-foreground">{humanize(conversationDetails.tenancy.status)}</span></div>
                      <DetailRows rows={[
                        ['Starts', formatDetailDate(conversationDetails.tenancy.startDate)],
                        ['Ends', formatDetailDate(conversationDetails.tenancy.endDate)],
                        ['Rent', formatNaira(conversationDetails.tenancy.rentAmount)],
                      ]} />
                      <Link href={`/dashboard/${userRole}/agreements/${conversationDetails.tenancy.id}`} className="inline-flex items-center text-xs font-medium text-primary hover:underline">Open agreement<ExternalLink className="ml-1.5 h-3 w-3" /></Link>
                    </div>}
                  </div>
                ) : <DetailEmpty>No tenancy or reservation is linked to this conversation.</DetailEmpty>}
              </DetailSection>

              <DetailSection title="Conversation status">
                <span className={cn('inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize', selectedConversation.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' : selectedConversation.status === 'blocked' ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground')}>
                  {humanize(selectedConversation.status)}
                </span>
              </DetailSection>

              <DetailSection title="Assigned team member">
                {detailsLoading && !conversationDetails ? <DetailSkeleton /> : conversationDetails?.assignedTeamMember ? (
                  <div className="flex min-w-0 gap-3">
                    <Avatar name={conversationDetails.assignedTeamMember.fullName} src={conversationDetails.assignedTeamMember.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{conversationDetails.assignedTeamMember.fullName || 'Team member'}</p>
                      <p className="text-xs capitalize text-muted-foreground">{roleName(conversationDetails.assignedTeamMember.role)}</p>
                      {conversationDetails.assignedTeamMember.email && <a href={`mailto:${conversationDetails.assignedTeamMember.email}`} className="mt-1 block truncate text-xs text-primary hover:underline">{conversationDetails.assignedTeamMember.email}</a>}
                      {conversationDetails.assignedTeamMember.phone && <a href={`tel:${conversationDetails.assignedTeamMember.phone}`} className="mt-1 block text-xs text-primary hover:underline">{conversationDetails.assignedTeamMember.phone}</a>}
                    </div>
                  </div>
                ) : <DetailEmpty>No team member is assigned.</DetailEmpty>}
              </DetailSection>

              <DetailSection title="Related records">
                {detailsLoading && !conversationDetails ? <DetailSkeleton /> : conversationDetails?.relatedRecords.length ? (
                  <div className="space-y-3">
                    {conversationDetails.relatedRecords.map((record) => record.href ? (
                      <Link key={record.id} href={record.href} className="group block min-w-0">
                        <span className="block truncate text-xs font-medium group-hover:text-primary">{record.label}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{record.summary}</span>
                      </Link>
                    ) : (
                      <div key={record.id}><p className="text-xs font-medium">{record.label}</p><p className="mt-0.5 text-xs text-muted-foreground">{record.summary}</p></div>
                    ))}
                  </div>
                ) : <DetailEmpty>No other records are linked.</DetailEmpty>}
              </DetailSection>

              <DetailSection title="Shared files">
                {messagesLoading && !messages.length && !conversationDetails?.sharedFiles.length ? <DetailSkeleton /> : sidebarFiles.length ? (
                  <div className="space-y-3">
                    {sidebarFiles.map((file) => <div key={file.id} className="flex min-w-0 items-start gap-2.5">
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        {file.attachmentUrl ? <a href={file.attachmentUrl} target="_blank" rel="noreferrer" className="block truncate text-xs font-medium hover:text-primary">{file.label}</a> : <span className="block truncate text-xs font-medium">{file.label}</span>}
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{attachmentLabel(file.attachmentType)}{file.senderName ? ` · ${file.senderName}` : ''} · {formatDetailDate(file.createdAt)}</span>
                      </span>
                    </div>)}
                  </div>
                ) : <DetailEmpty>No files have been shared.</DetailEmpty>}
              </DetailSection>

              <DetailSection title="Important dates">
                {detailsLoading && !conversationDetails ? <DetailSkeleton /> : importantDates.length ? <DetailRows rows={importantDates.map((item) => [item.label, formatDetailDate(item.value)])} /> : <DetailEmpty>No important dates are linked.</DetailEmpty>}
              </DetailSection>

              <DetailSection title="Conversation actions">
                <div className="flex flex-col gap-2">
                  <Button size="sm" variant="outline" className="justify-start" onClick={() => void copyConversationLink()}><Copy className="mr-2 h-3.5 w-3.5" />Copy conversation link</Button>
                  <Button size="sm" variant="outline" className="justify-start" disabled={selectedConversation.status === 'blocked'} onClick={() => void toggleArchive()}>
                    {selectedConversation.status === 'archived' ? <ArchiveRestore className="mr-2 h-3.5 w-3.5" /> : <Archive className="mr-2 h-3.5 w-3.5" />}
                    {selectedConversation.status === 'archived' ? 'Reopen conversation' : 'Archive conversation'}
                  </Button>
                  {conversationDetails?.listing?.id && <Button size="sm" variant="ghost" className="justify-start" asChild><Link href={`/listings/${conversationDetails.listing.id}`}><Building2 className="mr-2 h-3.5 w-3.5" />Open property listing</Link></Button>}
                </div>
              </DetailSection>
            </div>
          </aside>
        )}
      </section>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Start from a property record</DialogTitle>
            <DialogDescription>Messages start from an authorised listing, reservation, tenant, or operations record so each participant sees the right context.</DialogDescription>
          </DialogHeader>
          <div className="mt-2 divide-y divide-border rounded-xl border border-border">
            {config.startLinks.map((item) => <Link key={item.href} href={item.href} onClick={() => setNewOpen(false)} className="flex items-center justify-between gap-3 p-3 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-muted/50"><span className="flex items-start gap-3"><span className="mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><CircleHelp className="h-4 w-4" /></span><span><span className="block text-sm font-medium">{item.label}</span><span className="mt-0.5 block text-xs text-muted-foreground">{item.detail}</span></span></span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" /></Link>)}
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function Metric({ label, value, detail, icon }: { label: string; value: number; detail: string; icon: ReactNode }) {
  return <div className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0 sm:px-5"><span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">{icon}</span><div className="min-w-0"><p className="flex items-baseline gap-2"><span className="text-lg font-semibold tabular-nums">{value}</span><span className="text-xs font-medium text-muted-foreground">{label}</span></p><p className="truncate text-[11px] text-muted-foreground">{detail}</p></div></div>;
}

function StateMessage({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return <div className="flex min-h-48 flex-col items-center justify-center px-6 py-10 text-center"><span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground"><Inbox className="h-4 w-4" /></span><p className="text-sm font-semibold text-foreground">{title}</p><p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">{detail}</p>{action && <div className="mt-4">{action}</div>}</div>;
}

function emptyTitle(view: InboxView) {
  if (view === 'unread') return 'You are all caught up';
  if (view === 'awaiting') return 'No replies waiting';
  if (view === 'archived') return 'No archived conversations';
  return 'No conversations yet';
}

function emptyDetail(view: InboxView) {
  if (view === 'unread') return 'New messages will appear here when someone replies.';
  if (view === 'awaiting') return 'Messages from your contacts that need a reply will appear here.';
  if (view === 'archived') return 'Archived threads will stay available here for reference.';
  return 'Start from a property or account record to open a conversation with an authorised contact.';
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-t border-border pt-4 first:border-t-0 first:pt-0">
    <h3 className="mb-2.5 text-xs font-semibold text-foreground">{title}</h3>
    {children}
  </section>;
}

function DetailRows({ rows }: { rows: Array<readonly [string, string | null | undefined]> }) {
  const visibleRows = rows.filter(([, value]) => !!value);
  if (!visibleRows.length) return <DetailEmpty>No dates or values are available.</DetailEmpty>;
  return <dl className="space-y-1.5">
    {visibleRows.map(([label, value]) => <div key={label} className="flex items-start justify-between gap-3 text-xs">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-foreground">{value}</dd>
    </div>)}
  </dl>;
}

function DetailEmpty({ children }: { children: ReactNode }) {
  return <p className="text-xs leading-5 text-muted-foreground">{children}</p>;
}

function DetailSkeleton() {
  return <div className="space-y-2" role="status" aria-label="Loading conversation details">
    <span className="block h-3 w-2/3 animate-pulse rounded bg-muted" />
    <span className="block h-3 w-full animate-pulse rounded bg-muted" />
    <span className="block h-3 w-1/2 animate-pulse rounded bg-muted" />
  </div>;
}
