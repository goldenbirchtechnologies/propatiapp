'use client';

import { useTranslations } from 'next-intl';
import { AgentSummary, AgentStatCard, AgentPageHeader, AgentCard } from '../_lib/agent-ui';
import biz from '@/components/agent/workspace/business.module.css';
import { PropertyArt } from '@/components/agent/workspace/property-art';
import { useMemo, useState } from 'react';
import { apiEndpoints } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileText,
  Loader2,
  MapPin,
  Search,
  Users,
  X,
} from 'lucide-react';

type Listing = {
  id: string;
  title: string;
  name?: string;
  address: string;
  area?: string | null;
  city?: string | null;
  state?: string | null;
  propertyType?: string | null;
  category?: string | null;
  status?: string | null;
  images?: { url: string }[];
};
type Invite = {
  id: string;
  status: string;
  createdAt: string | Date;
  effectiveFrom?: string | Date | null;
  effectiveUntil?: string | Date | null;
  scope?: string | null;
  permissions?: unknown;
  commissionTerms?: unknown;
  message?: string | null;
  sender?: { id: string; fullName: string | null; email: string; avatarUrl?: string | null } | null;
  listingIds?: unknown;
  propertyIds?: unknown;
  assignments?: { id: string; kind?: string; listing: Listing }[];
};
type Filter = 'all' | 'pending' | 'accepted' | 'declined';
type Props = { invites: Invite[]; email: string };

const date = (value?: string | Date | null) =>
  value
    ? new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }).format(
        new Date(value)
      )
    : 'Not specified';
const label = (value?: string | null) =>
  value ? value.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Not specified';
const list = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
function inviteState(invite: Invite): Filter | 'expired' | 'revoked' {
  if (invite.status === 'pending' && invite.effectiveUntil && new Date(invite.effectiveUntil) <= new Date())
    return 'expired';
  if (invite.status === 'revoked') return 'revoked';
  if (invite.status === 'declined') return 'declined';
  if (invite.status === 'accepted') return 'accepted';
  return 'pending';
}

export default function AcceptInviteClient({ invites: initialInvites }: Props) {
  const copyText = useTranslations();

  const [invites, setInvites] = useState(initialInvites);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Invite | null>(null);
  const [confirm, setConfirm] = useState<{ invite: Invite; action: 'accept' | 'decline' } | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const counts = useMemo(
    () => ({
      all: invites.length,
      pending: invites.filter((invite) => inviteState(invite) === 'pending').length,
      accepted: invites.filter((invite) => inviteState(invite) === 'accepted').length,
      declined: invites.filter((invite) => ['declined', 'revoked', 'expired'].includes(inviteState(invite)))
        .length,
    }),
    [invites]
  );
  const filtered = useMemo(
    () =>
      invites.filter((invite) => {
        const state = inviteState(invite);
        const haystack = [
          invite.sender?.fullName,
          invite.sender?.email,
          invite.message,
          ...(invite.assignments?.flatMap((a) => [
            a.listing.title,
            a.listing.address,
            a.listing.area,
            a.listing.city,
          ]) ?? []),
        ]
          .join(' ')
          .toLowerCase();
        return (
          (filter === 'all' ||
            state === filter ||
            (filter === 'declined' && ['declined', 'revoked', 'expired'].includes(state))) &&
          haystack.includes(query.toLowerCase())
        );
      }),
    [filter, invites, query]
  );
  const runAction = async () => {
    if (!confirm) return;
    const { invite, action } = confirm;
    setActionId(invite.id);
    setError(null);
    try {
      const response =
        action === 'accept'
          ? await apiEndpoints.agentInvites.accept(invite.id)
          : await apiEndpoints.agentInvites.decline(invite.id);
      if (!response?.success) throw new Error('The invitation could not be updated.');
      setInvites((current) =>
        current.map((item) =>
          item.id === invite.id ? { ...item, status: action === 'accept' ? 'accepted' : 'declined' } : item
        )
      );
      setSelected(null);
      setConfirm(null);
      toast({
        title: action === 'accept' ? 'Invitation accepted' : 'Invitation declined',
        description:
          action === 'accept'
            ? 'The assigned properties are now available in your workspace.'
            : 'The invitation remains in your history.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Connection failed. Please try again.';
      setError(message);
      toast({ title: 'Could not update invitation', description: message, variant: 'destructive' });
    } finally {
      setActionId(null);
    }
  };
  return (
    <div className="space-y-5">
      <AgentPageHeader
        title={copyText('navigation.invitations')}
        description="Review requests from landlords and check your assignment terms."
      />
      <AgentSummary>
        <AgentStatCard
          label="All invitations"
          value={counts.all}
          icon={<Users />}
          onClick={() => setFilter('all')}
        />
        <AgentStatCard
          label={copyText('common.pending')}
          value={counts.pending}
          icon={<Clock3 />}
          accent="amber"
          onClick={() => setFilter('pending')}
        />
        <AgentStatCard
          label={copyText('common.accepted')}
          value={counts.accepted}
          icon={<CheckCircle2 />}
          onClick={() => setFilter('accepted')}
        />
        <AgentStatCard
          label={copyText('operations.history')}
          value={counts.declined}
          icon={<FileText />}
          onClick={() => setFilter('declined')}
        />
      </AgentSummary>
      <AgentCard className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <div className="flex max-w-full gap-1 overflow-x-auto">
            {(['all', 'pending', 'accepted', 'declined'] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={item === filter}
                onClick={() => setFilter(item)}
                className={`shrink-0 rounded-lg px-3 py-2 text-[13px] font-medium ${item === filter ? 'bg-[var(--tint)] text-[var(--action)]' : 'text-muted-foreground hover:bg-muted'}`}
              >
                {item === 'declined' ? copyText('operations.history') : label(item)}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search invitations"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search landlord or property"
              className="h-10 pl-9"
            />
          </div>
        </div>
        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {filtered.length === 0 ? (
          <EmptyState filter={filter} query={query} />
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((invite) => (
              <InvitationCard
                key={invite.id}
                invite={invite}
                onReview={() => setSelected(invite)}
                onAccept={() => setConfirm({ invite, action: 'accept' })}
                onDecline={() => setConfirm({ invite, action: 'decline' })}
                busy={actionId === invite.id}
              />
            ))}
          </div>
        )}
      </AgentCard>
      {selected && (
        <Drawer
          invite={selected}
          onClose={() => setSelected(null)}
          onAccept={() => setConfirm({ invite: selected, action: 'accept' })}
          onDecline={() => setConfirm({ invite: selected, action: 'decline' })}
          busy={actionId === selected.id}
        />
      )}
      {confirm && (
        <Confirm
          invite={confirm.invite}
          action={confirm.action}
          busy={actionId === confirm.invite.id}
          onCancel={() => setConfirm(null)}
          onConfirm={runAction}
        />
      )}
    </div>
  );
}

function statusTone(state: ReturnType<typeof inviteState>) {
  return state === 'pending'
    ? 'border-amber-200 bg-amber-50 text-amber-700'
    : state === 'accepted'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : 'border-zinc-200 bg-zinc-50 text-zinc-600';
}
function InvitationCard({
  invite,
  onReview,
  onAccept,
  onDecline,
  busy,
}: {
  invite: Invite;
  onReview: () => void;
  onAccept: () => void;
  onDecline: () => void;
  busy: boolean;
}) {
  const copyText = useTranslations();

  const state = inviteState(invite);
  const assignments = invite.assignments ?? [];
  const name = invite.sender?.fullName || 'Property owner';
  return (
    <article className={biz.invitation}>
      <div className="flex min-w-0 gap-3">
        <Avatar name={name} src={invite.sender?.avatarUrl} />
        <div className="min-w-0">
          <button onClick={onReview} className="text-left font-semibold hover:text-primary">
            {name}
          </button>
          <p className="mt-0.5 text-xs text-muted-foreground">{date(invite.createdAt)}</p>
        </div>
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Assignment</p>
        <p className="mt-1 font-medium">
          {invite.scope === 'all'
            ? 'Portfolio-wide'
            : copyText('workflow.selected', { value: assignments.length || list(invite.listingIds).length + list(invite.propertyIds).length })}
        </p>
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Access until</p>
        <p className="mt-1">{date(invite.effectiveUntil)}</p>
      </div>
      <span className={`w-fit rounded-md border px-2 py-1 text-xs font-medium ${statusTone(state)}`}>
        {label(state)}
      </span>
      <button
        type="button"
        onClick={onReview}
        className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary"
      >
        {state === 'pending' ? copyText('common.review') : copyText('common.details')} <ChevronRight size={16} />
      </button>
      {state === 'pending' && (
        <div className="col-span-full flex flex-wrap items-center justify-end gap-2">
          {invite.message && <p className="mr-auto text-sm text-muted-foreground">{invite.message}</p>}
          <Button variant="outline" size="sm" onClick={onDecline} disabled={busy}>
            {copyText('public.decline')}
          </Button>
          <Button size="sm" onClick={onAccept} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Accept invitation
          </Button>
        </div>
      )}
    </article>
  );
}
function Meta({ label: text, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-zinc-500">{text}</p>
      <p className="mt-1 truncate font-medium text-zinc-800 dark:text-zinc-200">{value}</p>
    </div>
  );
}
function commission(value: unknown) {
  if (!value || typeof value !== 'object' || Object.keys(value).length === 0) return 'Not specified';
  const record = value as Record<string, unknown>;
  return typeof record.percentage === 'number'
    ? `${record.percentage}%`
    : typeof record.amount === 'number'
      ? `₦${record.amount.toLocaleString('en-NG')}`
      : 'Specified in terms';
}
function Avatar({ name, src }: { name: string; src?: string | null }) {
  return (
    <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-emerald-100 font-semibold text-emerald-700">
      {src ? (
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        name
          .split(' ')
          .map((part) => part[0])
          .slice(0, 2)
          .join('')
          .toUpperCase()
      )}
    </div>
  );
}
function EmptyState({ filter, query }: { filter: Filter; query: string }) {
  const title = query
    ? 'No matching invitations'
    : filter === 'pending'
      ? "You're all caught up"
      : filter === 'declined'
        ? 'No past invitations'
        : filter === 'accepted'
          ? 'No accepted invitations yet'
          : 'No invitations yet';
  const description = query
    ? 'Try adjusting your search or removing some filters.'
    : filter === 'pending'
      ? 'You have no pending invitations at the moment.'
      : filter === 'declined'
        ? 'Declined, expired and revoked invitations appear here.'
        : filter === 'accepted'
          ? 'Invitations you accept will appear here.'
          : "When landlords invite you to manage their properties, you'll find their requests here.";
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-16 text-center dark:border-white/15 dark:bg-zinc-900">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10">
        <Users className="h-5 w-5" />
      </div>
      <h2 className="mt-4 text-base font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-zinc-500">{description}</p>
    </div>
  );
}
function Drawer({
  invite,
  onClose,
  onAccept,
  onDecline,
  busy,
}: {
  invite: Invite;
  onClose: () => void;
  onAccept: () => void;
  onDecline: () => void;
  busy: boolean;
}) {
  const copyText = useTranslations();

  const state = inviteState(invite);
  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label={copyText('workflow.closeDetails')}
        onClick={onClose}
        className="absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={copyText('operations.invitationDetails')}
        className="absolute right-0 top-0 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl dark:bg-zinc-900"
      >
        <div className="flex items-start justify-between border-b border-zinc-200 p-5 dark:border-white/10">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-emerald-600">{copyText('operations.invitationDetails')}</p>
            <h2 className="mt-1 text-xl font-semibold">{invite.sender?.fullName || copyText('common.propertyOwner')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100"
            aria-label={copyText('common.close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center gap-3">
            <Avatar name={invite.sender?.fullName || 'Owner'} src={invite.sender?.avatarUrl} />
            <div>
              <p className="font-medium">{invite.sender?.fullName || copyText('common.propertyOwner')}</p>
              <p className="text-sm text-zinc-500">{invite.sender?.email}</p>
            </div>
            <span
              className={`ml-auto rounded-md border px-2 py-1 text-xs font-semibold ${statusTone(state)}`}
            >
              {state === 'expired' ? copyText('common.expired') : label(state)}
            </span>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-4 rounded-lg bg-zinc-50 p-4 text-sm dark:bg-white/5">
            <Meta label="Received" value={date(invite.createdAt)} />
            <Meta label={copyText('common.expires')} value={date(invite.effectiveUntil)} />
            <Meta label="Start date" value={date(invite.effectiveFrom)} />
            <Meta label="Scope" value={invite.scope === 'all' ? 'Portfolio-wide' : 'Selected properties'} />
          </div>
          {invite.message && (
            <DetailSection title={copyText('dashboard.message')}>
              <p className="text-sm text-muted-foreground">{invite.message}</p>
            </DetailSection>
          )}
          {state === 'accepted' && (
            <a
              className="mt-4 inline-flex items-center text-sm font-semibold text-primary"
              href="/dashboard/agent/properties"
            >
              View assigned properties <ChevronRight size={15} />
            </a>
          )}
          <DetailSection title={copyText('navigation.assignedProperties')}>
            <div className="space-y-2">
              {invite.assignments?.length ? (
                invite.assignments.map((assignment) => (
                  <div
                    key={assignment.id}
                    className="flex items-center gap-3 rounded-lg border border-zinc-200 p-3 dark:border-white/10"
                  >
                    <PropertyArt
                      src={assignment.listing.images?.[0]?.url ?? null}
                      name={assignment.listing.title}
                      category={assignment.listing.propertyType ?? undefined}
                      className="block h-12 w-16 shrink-0 overflow-hidden rounded-lg"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{assignment.listing.title}</p>
                      <p className="mt-1 flex items-center gap-1 truncate text-xs text-zinc-500">
                        <MapPin className="h-3 w-3" />
                        {assignment.listing.address}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {label(assignment.listing.propertyType || assignment.listing.category)} ·{' '}
                        {label(assignment.listing.status)}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-zinc-500">
                  {invite.scope === 'all'
                    ? 'All properties in the owner portfolio.'
                    : 'Property details were not specified.'}
                </p>
              )}
            </div>
          </DetailSection>
          <DetailSection title="Your permissions">
            <div className="grid gap-2 sm:grid-cols-2">
              {list(invite.permissions).length ? (
                list(invite.permissions).map((permission) => (
                  <div
                    key={permission}
                    className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-300"
                  >
                    <Check className="h-4 w-4 text-emerald-600" />
                    {label(permission)}
                  </div>
                ))
              ) : (
                <p className="text-sm text-zinc-500">
                  No permissions specified. Access will follow the assignment record.
                </p>
              )}
            </div>
          </DetailSection>
          <DetailSection title="Commercial terms">
            <div className="grid grid-cols-2 gap-4 text-sm">
              <Meta label={copyText('operations.commission')} value={commission(invite.commissionTerms)} />
              <Meta
                label="Duration"
                value={
                  invite.effectiveUntil
                    ? `${date(invite.effectiveFrom)} – ${date(invite.effectiveUntil)}`
                    : 'Not specified'
                }
              />
            </div>
          </DetailSection>
        </div>
        {state === 'pending' && (
          <div className="flex gap-2 border-t border-zinc-200 p-5 dark:border-white/10">
            <Button variant="outline" className="flex-1" onClick={onDecline} disabled={busy}>
              {copyText('public.decline')}
            </Button>
            <Button className="flex-1" onClick={onAccept} disabled={busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Accept invitation
            </Button>
          </div>
        )}
      </aside>
    </div>
  );
}
function DetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-7">
      <h3 className="mb-3 text-sm font-semibold text-zinc-950 dark:text-white">{title}</h3>
      {children}
    </section>
  );
}
function Confirm({
  invite,
  action,
  busy,
  onCancel,
  onConfirm,
}: {
  invite: Invite;
  action: 'accept' | 'decline';
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const copyText = useTranslations();

  const accepting = action === 'accept';
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-zinc-950/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl dark:bg-zinc-900"
      >
        <div
          className={`grid h-10 w-10 place-items-center rounded-lg ${accepting ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}
        >
          {accepting ? <CheckCircle2 className="h-5 w-5" /> : <X className="h-5 w-5" />}
        </div>
        <h2 className="mt-4 text-lg font-semibold">
          {accepting ? 'Accept this invitation?' : 'Decline this invitation?'}
        </h2>
        <p className="mt-2 text-sm leading-6 text-zinc-500">
          {accepting
            ? `You are accepting ${invite.sender?.fullName || 'the owner'}'s assignment for ${invite.assignments?.length || list(invite.listingIds).length + list(invite.propertyIds).length} properties.`
            : 'This will notify the owner that you are not taking on this assignment. The invitation will remain in your history.'}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel} disabled={busy}>
            {copyText('common.cancel')}
          </Button>
          <Button variant={accepting ? 'default' : 'destructive'} onClick={onConfirm} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {accepting ? 'Confirm acceptance' : 'Decline invitation'}
          </Button>
        </div>
      </div>
    </div>
  );
}
