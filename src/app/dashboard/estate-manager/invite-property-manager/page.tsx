'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Info,
  Loader2,
  Mail,
  MessageSquare,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useOrganizations, useOrganizationListings } from '@/hooks/useOrganizations';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  MANAGER_PERMISSION_GROUPS,
  MANAGER_PERMISSION_PRESETS,
  OWNER_PERMISSION_GROUPS,
  OWNER_PERMISSION_PRESETS,
  type PermissionGroup,
} from '@/lib/estate-invitation-permissions';

type InviteType = 'manager' | 'owner';
type Scope = 'current' | 'selected' | 'future';
type Preset = 'limited' | 'operations' | 'finance' | 'full' | 'custom';

type PropertyOption = {
  id: string;
  title: string;
  address: string;
  city?: string | null;
  state?: string | null;
  status?: string | null;
};

type EmailStatus = 'available' | 'registered' | 'pending' | 'active' | 'expired';

const MANAGER_PRESET_OPTIONS: Array<{ id: Exclude<Preset, 'custom'>; label: string; description: string }> = [
  { id: 'limited', label: 'Limited access', description: 'Read-only operational context for a new team member.' },
  { id: 'operations', label: 'Operations manager', description: 'Resident, lease, maintenance and inspection workflow.' },
  { id: 'finance', label: 'Finance access', description: 'Payment records, invoices and financial reporting.' },
  { id: 'full', label: 'Full property management', description: 'All manager permissions, including sensitive actions.' },
];

const OWNER_PRESET_OPTIONS: Array<{ id: Exclude<Preset, 'custom'>; label: string; description: string }> = [
  { id: 'limited', label: 'Owner overview', description: 'Property, occupancy and maintenance visibility.' },
  { id: 'finance', label: 'Owner finance', description: 'Statements, collections and expenditure visibility.' },
];

const initialExpanded = (groups: PermissionGroup[]) => Object.fromEntries(groups.map((group) => [group.id, true]));

function SectionHeading({ number, title, description }: { number: string; title: string; description: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-300">{number}</p>
      <h2 className="mt-1 text-lg font-semibold tracking-tight text-zinc-950 dark:text-white">{title}</h2>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">{description}</p>
    </div>
  );
}

function RoleCard({ selected, onClick, icon, title, description }: { selected: boolean; onClick: () => void; icon: ReactNode; title: string; description: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'group relative flex min-h-[148px] flex-1 flex-col items-start rounded-xl border p-5 text-left transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950',
        selected
          ? 'border-emerald-600 bg-emerald-50/80 ring-1 ring-emerald-600/20 dark:border-emerald-400 dark:bg-emerald-500/10'
          : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/80',
      )}
    >
      <span className={cn('flex h-10 w-10 items-center justify-center rounded-lg', selected ? 'bg-emerald-700 text-white dark:bg-emerald-400 dark:text-emerald-950' : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300')}>
        {icon}
      </span>
      <span className="mt-4 flex w-full items-center justify-between gap-3">
        <span className="font-semibold text-zinc-950 dark:text-white">{title}</span>
        <span className={cn('flex h-5 w-5 items-center justify-center rounded-full border', selected ? 'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-emerald-950' : 'border-zinc-300 dark:border-zinc-600')}>
          {selected && <Check className="h-3.5 w-3.5" />}
        </span>
      </span>
      <span className="mt-1 text-sm leading-5 text-zinc-600 dark:text-zinc-400">{description}</span>
    </button>
  );
}

function PermissionGroups({ groups, selected, expanded: _expanded, onToggle, onToggleOpen: _onToggleOpen, onToggleGroup, onExpandAll, onCollapseAll }: { groups: PermissionGroup[]; selected: string[]; expanded: Record<string, boolean>; onToggle: (permissionId: string) => void; onToggleOpen: (group: PermissionGroup) => void; onToggleGroup: (group: PermissionGroup) => void; onExpandAll: () => void; onCollapseAll: () => void }) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => initialExpanded(groups));
  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400"><span>{selected.length} enabled</span><span aria-hidden="true">·</span><span>{groups.length} categories</span></div>
        <div className="flex items-center gap-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><button type="button" onClick={() => { setOpenGroups(initialExpanded(groups)); onExpandAll(); }} className="hover:underline">Expand all</button><button type="button" onClick={() => { setOpenGroups(Object.fromEntries(groups.map((group) => [group.id, false]))); onCollapseAll(); }} className="hover:underline">Collapse all</button></div>
      </div>
      <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {groups.map((group) => {
          const groupIds = group.permissions.map((permission) => permission.id);
          const selectedCount = groupIds.filter((id) => selected.includes(id)).length;
          const allSelected = selectedCount === groupIds.length;
          return (
            <div key={group.id} className="py-4">
              <div className="flex items-start justify-between gap-4">
                <button type="button" onClick={() => setOpenGroups((current) => ({ ...current, [group.id]: !current[group.id] }))} className="flex min-w-0 items-start gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                  <ChevronDown className={cn('mt-0.5 h-4 w-4 shrink-0 text-zinc-400 transition-transform', !openGroups[group.id] && '-rotate-90')} />
                  <span><span className="block font-semibold text-zinc-900 dark:text-white">{group.label}</span><span className="mt-0.5 block text-xs leading-5 text-zinc-500 dark:text-zinc-400">{group.description}</span></span>
                </button>
                <div className="flex shrink-0 items-center gap-3 text-xs font-semibold"><span className="text-zinc-500 dark:text-zinc-400">{selectedCount}/{groupIds.length}</span><button type="button" onClick={() => onToggleGroup(group)} className="text-emerald-700 hover:underline dark:text-emerald-300">{allSelected ? 'Clear' : 'Select all'}</button></div>
              </div>
              {openGroups[group.id] && <div className="mt-3 space-y-1 pl-7">{group.permissions.map((permission) => { const checked = selected.includes(permission.id); return <label key={permission.id} className={cn('flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 transition-colors', checked ? 'border-emerald-600/40 bg-emerald-50/60 dark:border-emerald-400/30 dark:bg-emerald-500/5' : 'border-transparent hover:bg-zinc-50 dark:hover:bg-zinc-800/60')}><input type="checkbox" checked={checked} onChange={() => onToggle(permission.id)} className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-600 dark:border-zinc-600 dark:bg-zinc-900" /><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2 text-sm font-medium text-zinc-900 dark:text-white">{permission.label}{permission.sensitive && <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-400/10 dark:text-amber-300"><AlertTriangle className="h-3 w-3" />Sensitive</span>}</span><span className="mt-0.5 block text-xs leading-5 text-zinc-500 dark:text-zinc-400">{permission.description}</span></span></label>; })}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PropertyPicker({ properties, loading, query, selectedIds, onQueryChange, onToggle, onRemove, ownerMode }: { properties: PropertyOption[]; loading: boolean; query: string; selectedIds: string[]; onQueryChange: (value: string) => void; onToggle: (id: string) => void; onRemove: (id: string) => void; ownerMode?: boolean }) {
  const filtered = properties.filter((property) => `${property.title} ${property.address} ${property.city || ''} ${property.state || ''}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
      <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" /><input value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Search properties by name or location" className="h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white" /></div>
      {selectedIds.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{selectedIds.map((id) => { const property = properties.find((item) => item.id === id); return <span key={id} className="inline-flex max-w-full items-center gap-2 rounded-md bg-emerald-100 px-2.5 py-1.5 text-xs font-medium text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"><span className="max-w-[220px] truncate">{property?.title || 'Selected property'}</span><button type="button" onClick={() => onRemove(id)} className="rounded p-0.5 hover:bg-emerald-200 dark:hover:bg-emerald-500/20" aria-label={`Remove ${property?.title || 'selected property'}`}><span aria-hidden="true">×</span></button></span>; })}</div>}
      <div className="mt-3 overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {loading ? <div className="flex items-center gap-2 px-3 py-4 text-sm text-zinc-500"><Loader2 className="h-4 w-4 animate-spin" />Loading properties…</div> : properties.length === 0 ? <div className="px-4 py-5"><p className="text-sm font-semibold text-zinc-900 dark:text-white">No properties have been added yet.</p><p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">Add a property to your portfolio before assigning property-specific access.</p><Link href="/dashboard/estate-manager/listings/new" className="mt-3 inline-flex text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300">Add a property <ChevronRight className="ml-1 h-3.5 w-3.5" /></Link></div> : filtered.length === 0 ? <p className="px-4 py-5 text-sm text-zinc-500 dark:text-zinc-400">No properties match “{query}”.</p> : <div className="max-h-64 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">{filtered.map((property) => { const checked = selectedIds.includes(property.id); return <label key={property.id} className="flex cursor-pointer items-center gap-3 px-3 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"><input type="checkbox" checked={checked} onChange={() => onToggle(property.id)} className="h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-600 dark:border-zinc-600 dark:bg-zinc-900" /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-zinc-900 dark:text-white">{property.title}</span><span className="mt-0.5 block truncate text-xs text-zinc-500 dark:text-zinc-400">{property.address}{property.city ? ` · ${property.city}` : ''}</span></span>{checked && <Check className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />}</label>; })}</div>}
      </div>
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{ownerMode ? 'Owner invitations are tied to the selected ownership record.' : `${selectedIds.length} ${selectedIds.length === 1 ? 'property' : 'properties'} selected`}</p>
    </div>
  );
}

export default function InvitePropertyManagerPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { data: orgsData } = useOrganizations();
  const org = orgsData?.data?.[0];
  const orgId = org?.id || '';
  const { data: listingsData, isLoading: listingsLoading } = useOrganizationListings(orgId, { limit: 100 }, Boolean(orgId));
  const [inviteType, setInviteType] = useState<InviteType>('manager');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [scope, setScope] = useState<Scope>('current');
  const [propertyQuery, setPropertyQuery] = useState('');
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<string[]>([]);
  const [managerPermissions, setManagerPermissions] = useState<string[]>([...MANAGER_PERMISSION_PRESETS.limited]);
  const [ownerPermissions, setOwnerPermissions] = useState<string[]>([...OWNER_PERMISSION_PRESETS.limited]);
  const [managerPreset, setManagerPreset] = useState<Preset>('limited');
  const [ownerPreset, setOwnerPreset] = useState<Preset>('limited');
  const [expandedManager, setExpandedManager] = useState<Record<string, boolean>>(initialExpanded(MANAGER_PERMISSION_GROUPS));
  const [expandedOwner, setExpandedOwner] = useState<Record<string, boolean>>(initialExpanded(OWNER_PERMISSION_GROUPS));
  const [emailError, setEmailError] = useState('');
  const [emailStatus, setEmailStatus] = useState<{ state: EmailStatus; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [success, setSuccess] = useState<{ count: number; role: InviteType; email: string } | null>(null);

  const properties = useMemo<PropertyOption[]>(() => ((listingsData?.data || []) as Array<{ listing?: PropertyOption } | PropertyOption>).map((entry) => {
    const listing = 'listing' in entry && entry.listing ? entry.listing : entry as PropertyOption;
    return { id: listing.id, title: listing.title, address: listing.address || 'Address not available', city: listing.city, state: listing.state, status: listing.status };
  }).filter((property) => Boolean(property.id && property.title)), [listingsData?.data]);

  const isOwner = inviteType === 'owner';
  const permissionGroups = isOwner ? OWNER_PERMISSION_GROUPS : MANAGER_PERMISSION_GROUPS;
  const permissions = isOwner ? ownerPermissions : managerPermissions;
  const preset = isOwner ? ownerPreset : managerPreset;
  const presetOptions = isOwner ? OWNER_PRESET_OPTIONS : MANAGER_PRESET_OPTIONS;
  const expanded = isOwner ? expandedOwner : expandedManager;
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const selectedProperties = properties.filter((property) => selectedPropertyIds.includes(property.id));
  const requiresPropertySelection = isOwner || scope === 'selected';
  const hasValidScope = !requiresPropertySelection || selectedPropertyIds.length > 0;
  const blockedEmailStatus = !isOwner && (emailStatus?.state === 'active' || emailStatus?.state === 'pending');
  const canSubmit = Boolean(orgId && validEmail && !emailError && !blockedEmailStatus && permissions.length > 0 && hasValidScope && !listingsLoading && !submitting);

  const setRole = (nextRole: InviteType) => {
    setInviteType(nextRole);
    setSubmitError('');
    setEmailStatus(null);
    setScope(nextRole === 'owner' ? 'selected' : 'current');
  };

  const checkEmail = async () => {
    const nextEmail = email.trim().toLowerCase();
    if (!nextEmail) { setEmailError('Enter an email address.'); return; }
    if (!validEmail) { setEmailError('Enter a valid email address.'); return; }
    setEmailError('');
    if (isOwner || !orgId) return;
    try {
      const response = await fetch(`/api/dashboard/estate-manager/property-manager-invites?email=${encodeURIComponent(nextEmail)}`);
      const json = await response.json();
      if (!response.ok) return;
      const state = json?.data?.status as EmailStatus;
      const messages: Record<EmailStatus, string> = { available: 'No PropatiBox account is linked yet. They’ll be guided through account creation.', registered: 'This email already has a PropatiBox account and can accept immediately.', pending: 'An invitation is already pending for this email address.', active: 'This person is already an active workspace member.', expired: 'A previous invitation expired. A new invitation can be sent.' };
      if (state) setEmailStatus({ state, message: messages[state] });
    } catch { /* The submit endpoint remains the source of truth. */ }
  };

  const togglePermission = (permissionId: string) => {
    const update = (current: string[]) => current.includes(permissionId) ? current.filter((id) => id !== permissionId) : [...current, permissionId];
    if (isOwner) { setOwnerPermissions(update); setOwnerPreset('custom'); } else { setManagerPermissions(update); setManagerPreset('custom'); }
  };

  const applyPreset = (nextPreset: Exclude<Preset, 'custom'>) => {
    if (isOwner) {
      const next = nextPreset === 'finance' ? OWNER_PERMISSION_PRESETS.finance : OWNER_PERMISSION_PRESETS.limited;
      setOwnerPermissions([...next]); setOwnerPreset(nextPreset);
    } else {
      const next = MANAGER_PERMISSION_PRESETS[nextPreset];
      setManagerPermissions([...next]); setManagerPreset(nextPreset);
    }
  };

  const toggleGroup = (group: PermissionGroup) => {
    const ids = group.permissions.map((permission) => permission.id);
    const allSelected = ids.every((id) => permissions.includes(id));
    const next = allSelected ? permissions.filter((permission) => !ids.includes(permission)) : [...new Set([...permissions, ...ids])];
    if (isOwner) { setOwnerPermissions(next); setOwnerPreset('custom'); } else { setManagerPermissions(next); setManagerPreset('custom'); }
  };

  const toggleAllExpanded = (open: boolean) => {
    const next = Object.fromEntries(permissionGroups.map((group) => [group.id, open]));
    if (isOwner) setExpandedOwner(next); else setExpandedManager(next);
  };

  const toggleProperty = (id: string) => setSelectedPropertyIds((current) => current.includes(id) ? current.filter((propertyId) => propertyId !== id) : [...current, id]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    await checkEmail();
    if (!canSubmit) return;
    setSubmitting(true); setSubmitError('');
    try {
      if (isOwner) {
        const results = await Promise.all(selectedPropertyIds.map(async (listingId) => {
          const response = await fetch(`/api/orgs/${encodeURIComponent(orgId)}/owner-invites`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), listingId, permissions: ownerPermissions, message: message.trim() || undefined }) });
          const json = await response.json();
          if (!response.ok) throw new Error(json.error || 'We could not send the ownership invitation.');
          return json;
        }));
        setSuccess({ count: results.length, role: 'owner', email: email.trim() });
      } else {
        const response = await fetch('/api/dashboard/estate-manager/property-manager-invites', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), permissions: managerPermissions, scope, propertyIds: selectedPropertyIds, includeFutureProperties: scope === 'future', message: message.trim() || undefined }) });
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || 'We could not send the invitation.');
        setSuccess({ count: 1, role: 'manager', email: email.trim() });
      }
      toast({ title: 'Invitation sent', description: `The invitation has been sent to ${email.trim()}.` });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'We could not send the invitation.');
    } finally { setSubmitting(false); }
  };

  if (success) return <div className="mx-auto w-full max-w-3xl"><div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 dark:border-emerald-500/30 dark:bg-emerald-500/10"><CheckCircle2 className="h-10 w-10 text-emerald-700 dark:text-emerald-300" /><h1 className="mt-5 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">Invitation confirmed</h1><p className="mt-2 max-w-xl text-sm leading-6 text-zinc-700 dark:text-zinc-300">{success.count > 1 ? `${success.count} ownership invitations have` : 'The invitation has'} been created and sent to <strong>{success.email}</strong>. Access will activate only after the recipient accepts.</p><div className="mt-6 flex flex-wrap gap-3"><Link href="/dashboard/estate-manager/invite-property-manager" className="inline-flex h-10 items-center rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800">Invite another</Link><Link href="/dashboard/estate-manager/team" className="inline-flex h-10 items-center rounded-lg border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-800">Back to team</Link></div></div></div>;

  return (
    <div className="mx-auto w-full max-w-[1240px]">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400"><Link href="/dashboard/estate-manager" className="hover:text-zinc-900 dark:hover:text-white">Estate Management</Link><ChevronRight className="h-3.5 w-3.5" /><Link href="/dashboard/estate-manager/invite-property-manager" className="hover:text-zinc-900 dark:hover:text-white">Staff &amp; Vendors</Link><ChevronRight className="h-3.5 w-3.5" /><span className="font-medium text-zinc-800 dark:text-zinc-200">Invite Member</span></nav>
      <header className="mt-5 flex flex-col gap-4 border-b border-zinc-200 pb-6 dark:border-zinc-800 sm:flex-row sm:items-end sm:justify-between"><div><Link href="/dashboard/estate-manager/team" className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"><ArrowLeft className="h-4 w-4" />Back to team</Link><h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-[28px]">Invite team member</h1><p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">Invite a property manager or property owner to your estate management workspace and configure their access.</p></div><div className="hidden items-center gap-2 text-xs text-zinc-500 sm:flex"><ShieldCheck className="h-4 w-4 text-emerald-600" />Access is recorded and reviewable</div></header>

      <form onSubmit={submit} className="mt-8 grid gap-6 pb-8 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="invite-as-heading"><div className="mb-3 flex items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">Invite as</p><h2 id="invite-as-heading" className="mt-1 text-base font-semibold text-zinc-950 dark:text-white">Choose the relationship that fits this person’s work</h2></div><CircleHelp className="h-4 w-4 text-zinc-400" /></div><div className="flex flex-col gap-3 md:flex-row"><RoleCard selected={!isOwner} onClick={() => setRole('manager')} icon={<Building2 className="h-5 w-5" />} title="Property manager" description="Manages day-to-day property operations, tenants, leases, maintenance and assigned property activities." /><RoleCard selected={isOwner} onClick={() => setRole('owner')} icon={<UserRound className="h-5 w-5" />} title="Property owner" description="Accesses owned properties, ownership information, property performance and relevant financial records." /></div></section>

          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"><SectionHeading number="01 — Invitation details" title="Invitation details" description="Enter the email address of the person you want to invite." /><div className="mt-6 space-y-5"><div><label htmlFor="invite-email" className="text-sm font-medium text-zinc-900 dark:text-white">Email address <span className="text-red-600">*</span></label><div className="relative mt-2"><Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" /><input id="invite-email" type="email" value={email} onChange={(event) => { setEmail(event.target.value); setEmailStatus(null); }} onBlur={checkEmail} placeholder="name@company.com" autoComplete="email" aria-invalid={Boolean(emailError)} className={cn('h-11 w-full rounded-lg border bg-white pl-9 pr-3 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:ring-2 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500', emailError ? 'border-red-500 focus:border-red-500 focus:ring-red-500/15' : 'border-zinc-200 focus:border-emerald-600 focus:ring-emerald-600/15 dark:border-zinc-700')} /></div>{emailError ? <p className="mt-2 text-xs text-red-700 dark:text-red-300">{emailError}</p> : emailStatus ? <p className={cn('mt-2 flex items-start gap-1.5 text-xs leading-5', emailStatus.state === 'active' || emailStatus.state === 'pending' ? 'text-amber-700 dark:text-amber-300' : 'text-zinc-500 dark:text-zinc-400')}><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{emailStatus.message}</p> : <p className="mt-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400">People without an existing account will be guided through account creation when they accept.</p>}</div><div><label htmlFor="invite-message" className="flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-white">Personal invitation message <span className="text-xs font-normal text-zinc-400">Optional</span></label><div className="relative mt-2"><MessageSquare className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-400" /><textarea id="invite-message" value={message} onChange={(event) => setMessage(event.target.value.slice(0, 1000))} placeholder={isOwner ? 'Add context about the ownership invitation…' : 'Add a short note about the workspace and their responsibilities…'} rows={4} className="w-full resize-y rounded-lg border border-zinc-200 bg-white py-2.5 pl-9 pr-3 text-sm leading-6 text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500" /></div><p className="mt-1 text-right text-xs text-zinc-400">{message.length}/1,000</p></div></div></section>

          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"><SectionHeading number="02 — Access & permissions" title="Access & permissions" description="Configure exactly what this person can view and manage within your estate management workspace." /><div className="mt-6"><div className="flex items-start gap-3 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-950/70"><Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" /><p className="text-xs leading-5 text-zinc-600 dark:text-zinc-400">{isOwner ? 'Owner access is separate from manager access. It never includes tenant changes, lease termination or financial transaction controls by default.' : 'Presets populate individual permissions. You can adjust any permission after choosing one; changes will be marked Custom permissions.'}</p></div>{!isOwner && <div className="mt-5"><p className="text-sm font-medium text-zinc-900 dark:text-white">Permission preset</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{MANAGER_PRESET_OPTIONS.map((option) => <button key={option.id} type="button" aria-pressed={preset === option.id} onClick={() => applyPreset(option.id)} className={cn('rounded-lg border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600', preset === option.id ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-500/10' : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700')}><span className="flex items-center justify-between gap-2 text-sm font-semibold text-zinc-900 dark:text-white">{option.label}{preset === option.id && <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />}</span><span className="mt-1 block text-xs leading-5 text-zinc-500 dark:text-zinc-400">{option.description}</span></button>)}<div className={cn('rounded-lg border p-3', preset === 'custom' ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-500/10' : 'border-zinc-200 dark:border-zinc-800')}><p className="flex items-center justify-between gap-2 text-sm font-semibold text-zinc-900 dark:text-white">Custom permissions {preset === 'custom' && <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />}</p><p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">Selected automatically when individual permissions are changed.</p></div></div></div>}{isOwner && <div className="mt-5"><p className="text-sm font-medium text-zinc-900 dark:text-white">Owner access preset</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{OWNER_PRESET_OPTIONS.map((option) => <button key={option.id} type="button" aria-pressed={preset === option.id} onClick={() => applyPreset(option.id)} className={cn('rounded-lg border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600', preset === option.id ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-500/10' : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700')}><span className="flex items-center justify-between gap-2 text-sm font-semibold text-zinc-900 dark:text-white">{option.label}{preset === option.id && <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />}</span><span className="mt-1 block text-xs leading-5 text-zinc-500 dark:text-zinc-400">{option.description}</span></button>)}<div className={cn('rounded-lg border p-3', preset === 'custom' ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-500/10' : 'border-zinc-200 dark:border-zinc-800')}><p className="flex items-center justify-between gap-2 text-sm font-semibold text-zinc-900 dark:text-white">Custom permissions {preset === 'custom' && <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />}</p><p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">Adjust access without granting operational permissions.</p></div></div></div>}{(isOwner && permissions.some((permission) => permission === 'approve_authorized_expenses')) || (!isOwner && permissions.some((permission) => ['terminate_leases', 'remove_tenants', 'record_payments', 'approve_expenditure'].includes(permission))) ? <div className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:bg-amber-400/10 dark:text-amber-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Sensitive permissions are enabled. These actions should be used only within your existing authorization and audit process.</div> : null}<PermissionGroups groups={permissionGroups} selected={permissions} expanded={expanded} onToggle={togglePermission} onToggleGroup={toggleGroup} onExpandAll={() => toggleAllExpanded(true)} onCollapseAll={() => toggleAllExpanded(false)} /></div></section>

          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"><SectionHeading number="03 — Property access & assignment" title={isOwner ? 'Property access & assignment' : 'Property access & assignment'} description={isOwner ? 'Choose the property whose existing ownership relationship this invitation will use.' : 'Choose which properties this person can access. An empty selection never grants portfolio-wide access.'} />{isOwner ? <div className="mt-5 rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-900 dark:bg-blue-400/10 dark:text-blue-200"><Info className="mr-1 inline h-3.5 w-3.5" />Owner invitations use the existing ownership invitation workflow. Selecting a property here does not create an ownership relationship by itself.</div> : <div className="mt-5 grid gap-2 md:grid-cols-3">{([{ id: 'current', label: 'All current properties', description: 'Access properties currently in the portfolio. Future additions stay excluded.' }, { id: 'selected', label: 'Selected properties', description: 'Choose individual properties and keep the scope narrow.' }, { id: 'future', label: 'All current & future properties', description: 'Include existing properties and future additions. Broader access.' }] as Array<{ id: Scope; label: string; description: string }>).map((option) => <button key={option.id} type="button" onClick={() => setScope(option.id)} aria-pressed={scope === option.id} className={cn('rounded-lg border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600', scope === option.id ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-500/10' : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700')}><span className="flex items-center justify-between gap-2 text-sm font-semibold text-zinc-900 dark:text-white">{option.label}{scope === option.id && <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />}</span><span className="mt-1 block text-xs leading-5 text-zinc-500 dark:text-zinc-400">{option.description}</span></button>)}</div>}{(isOwner || scope === 'selected') && <PropertyPicker properties={properties} loading={listingsLoading} query={propertyQuery} selectedIds={selectedPropertyIds} onQueryChange={setPropertyQuery} onToggle={toggleProperty} onRemove={(id) => setSelectedPropertyIds((current) => current.filter((propertyId) => propertyId !== id))} ownerMode={isOwner} />}{!isOwner && scope !== 'selected' && !listingsLoading && properties.length === 0 && <div className="mt-5 rounded-lg border border-dashed border-zinc-300 px-4 py-4 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400"><p className="font-medium text-zinc-900 dark:text-white">No properties have been added yet.</p><p className="mt-1 text-xs">This scope can be saved, but the manager will have no property access until a property is added.</p><Link href="/dashboard/estate-manager/listings/new" className="mt-2 inline-flex text-xs font-semibold text-emerald-700 dark:text-emerald-300">Add a property <ChevronRight className="ml-1 h-3.5 w-3.5" /></Link></div>}</section>
        </div>

        <aside className="xl:sticky xl:top-[calc(var(--topbar-height)+1rem)] xl:self-start"><section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"><SectionHeading number="04 — Review invitation" title="Review invitation" description="Confirm the access before sending." /><dl className="mt-6 divide-y divide-zinc-100 text-sm dark:divide-zinc-800"><div className="flex items-start justify-between gap-4 py-3 first:pt-0"><dt className="text-zinc-500 dark:text-zinc-400">Invitee</dt><dd className="max-w-[180px] break-words text-right font-medium text-zinc-900 dark:text-white">{email || 'Not set'}</dd></div><div className="flex items-start justify-between gap-4 py-3"><dt className="text-zinc-500 dark:text-zinc-400">Role</dt><dd className="text-right font-medium text-zinc-900 dark:text-white">{isOwner ? 'Property owner' : 'Property manager'}</dd></div><div className="flex items-start justify-between gap-4 py-3"><dt className="text-zinc-500 dark:text-zinc-400">Permissions</dt><dd className="text-right font-medium tabular-nums text-zinc-900 dark:text-white">{permissions.length} enabled</dd></div><div className="flex items-start justify-between gap-4 py-3"><dt className="text-zinc-500 dark:text-zinc-400">Preset</dt><dd className="text-right font-medium text-zinc-900 dark:text-white">{preset === 'custom' ? 'Custom permissions' : presetOptions.find((option) => option.id === preset)?.label}</dd></div><div className="flex items-start justify-between gap-4 py-3"><dt className="text-zinc-500 dark:text-zinc-400">Property scope</dt><dd className="max-w-[170px] text-right font-medium text-zinc-900 dark:text-white">{isOwner ? `${selectedPropertyIds.length} selected` : scope === 'current' ? 'All current properties' : scope === 'future' ? 'Current & future properties' : `${selectedPropertyIds.length} selected`}</dd></div><div className="flex items-start justify-between gap-4 py-3 last:pb-0"><dt className="text-zinc-500 dark:text-zinc-400">Sensitive access</dt><dd className="text-right font-medium text-zinc-900 dark:text-white">{permissions.filter((permission) => (isOwner ? permission === 'approve_authorized_expenses' : ['terminate_leases', 'remove_tenants', 'record_payments', 'approve_expenditure'].includes(permission))).length || 'None'}</dd></div></dl>{selectedProperties.length > 0 && <div className="mt-5 border-t border-zinc-100 pt-4 dark:border-zinc-800"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">Assigned properties</p><ul className="mt-2 space-y-2">{selectedProperties.slice(0, 4).map((property) => <li key={property.id} className="truncate text-xs text-zinc-700 dark:text-zinc-300">{property.title}</li>)}{selectedProperties.length > 4 && <li className="text-xs text-zinc-500">+{selectedProperties.length - 4} more</li>}</ul></div>}</section><div className="mt-4 rounded-lg bg-zinc-100/80 p-3 text-xs leading-5 text-zinc-600 dark:bg-zinc-900/80 dark:text-zinc-400"><ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" />The recipient’s access activates only after they accept. You can change or revoke access from the team workspace.</div></aside>

        <div className="sticky bottom-3 z-10 flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white/95 p-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900/95 xl:col-start-1"><div className="flex items-start gap-2 text-xs leading-5 text-zinc-500 dark:text-zinc-400"><Info className="mt-0.5 h-4 w-4 shrink-0" /><span>{submitError || (blockedEmailStatus ? 'Resolve the existing invitation before sending a new one.' : !hasValidScope ? 'Choose at least one property for this scope.' : 'The invitation will be recorded after the server confirms it.')}</span></div><div className="flex shrink-0 items-center gap-2"><button type="button" onClick={() => router.back()} className="inline-flex h-10 items-center justify-center rounded-lg px-3 text-sm font-semibold text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white">Cancel</button><button type="submit" disabled={!canSubmit} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">{submitting && <Loader2 className="h-4 w-4 animate-spin" />}{submitting ? 'Sending invitation…' : isOwner ? 'Send ownership invitation' : 'Send invitation'}</button></div></div>
      </form>
    </div>
  );
}
