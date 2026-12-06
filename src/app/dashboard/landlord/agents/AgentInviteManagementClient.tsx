'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Mail,
  MoreHorizontal,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { apiEndpoints, type AgentInvite } from '@/lib/api';
import {
  AGENT_ADDITIONAL_PERMISSIONS,
  AGENT_PERMISSION_PRESETS,
  AGENT_SCOPE_DEFINITIONS,
  agentPermissionLabel,
} from '@/lib/agent-permissions';
import { cn } from '@/lib/utils';

export type AgentInviteWithRelations = Omit<AgentInvite, 'recipient'> & {
  permissions?: string[];
  listingIds?: string[];
  assignments?: { id: string; listing: { id: string; title: string; address: string } }[];
  recipient?: { id: string; fullName: string; email: string; role: string } | null;
};
export interface AgentAssignmentWithRelations {
  id: string;
  agent: { id: string; fullName: string | null };
  listing: { id: string; title: string };
  status: string;
}
export interface PropertyItem {
  id: string;
  title: string;
  address: string;
  area: string;
  state: string;
  listingIds?: string[];
  propertyIds?: string[];
}

type Tab = 'all' | 'active' | 'pending' | 'history';
type Role = 'Agent' | 'Property Manager' | 'Owner Co-Manager';
const permissionOptions = [
  ...AGENT_SCOPE_DEFINITIONS.map((scope) => [scope.id, scope.label, scope.description] as const),
  ...AGENT_ADDITIONAL_PERMISSIONS.map(
    (permission) => [permission.id, permission.label, permission.description] as const,
  ),
] as const;
const rolePresets: Record<Role, string[]> = {
  Agent: [...AGENT_PERMISSION_PRESETS.Agent],
  'Property Manager': [...AGENT_PERMISSION_PRESETS['Property Manager']],
  'Owner Co-Manager': [...AGENT_PERMISSION_PRESETS['Owner Co-Manager']],
};

function status(invite: AgentInviteWithRelations) {
  if (invite.status === 'accepted') return 'active';
  if (invite.status === 'revoked') return 'revoked';
  if (Date.now() - new Date(invite.createdAt).getTime() > 30 * 86400000) return 'expired';
  return 'pending';
}
function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'AG'
  );
}

export default function AgentInviteManagementClient({
  properties = [],
  initialInvites = [],
  initialAssignments: _initialAssignments = [],
  currentUserRole: _currentUserRole = 'landlord',
}: {
  properties?: PropertyItem[];
  initialInvites?: AgentInviteWithRelations[];
  initialAssignments?: AgentAssignmentWithRelations[];
  currentUserRole?: string;
}) {
  const { toast } = useToast();
  const [invites, setInvites] = useState(initialInvites);
  const [tab, setTab] = useState<Tab>('all');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [propertyFilter, setPropertyFilter] = useState('all');
  const [showInvite, setShowInvite] = useState(false);
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('Agent');
  const [permissions, setPermissions] = useState<string[]>(rolePresets.Agent);
  const [scope, setScope] = useState<'all' | 'specific'>('all');
  const [selectedProperties, setSelectedProperties] = useState<string[]>([]);
  const [propertySearch, setPropertySearch] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [reassignId, setReassignId] = useState<string | null>(null);
  const [reassignProperties, setReassignProperties] = useState<string[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<AgentInviteWithRelations | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiEndpoints.agentInvites.list({ page: 1, limit: 100 });
      const payload = response as
        { data?: AgentInviteWithRelations[] } | AgentInviteWithRelations[];
      setInvites(Array.isArray(payload) ? payload : payload.data || []);
    } catch {
      toast({ title: 'Could not refresh agents', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const latest = useMemo(() => {
    const map = new Map<string, AgentInviteWithRelations>();
    invites.forEach((invite) => {
      const key = invite.email.toLowerCase();
      if (!map.has(key) || new Date(invite.createdAt) > new Date(map.get(key)!.createdAt))
        map.set(key, invite);
    });
    return [...map.values()];
  }, [invites]);
  const counts = useMemo(
    () => ({
      total: latest.length,
      active: latest.filter((item) => status(item) === 'active').length,
      pending: latest.filter((item) => status(item) === 'pending').length,
      suspended: 0,
    }),
    [latest],
  );
  const filteredProperties = properties.filter((property) =>
    `${property.title} ${property.address} ${property.area} ${property.state}`
      .toLowerCase()
      .includes(propertySearch.toLowerCase()),
  );
  const filtered = latest.filter((invite) => {
    const state = status(invite);
    const value = `${invite.recipient?.fullName || ''} ${invite.email}`.toLowerCase();
    const matchesTab =
      tab === 'all' ||
      (tab === 'active' && state === 'active') ||
      (tab === 'pending' && state === 'pending') ||
      (tab === 'history' && state !== 'active' && state !== 'pending');
    const matchesSearch = !search || value.includes(search.toLowerCase());
    const property = properties.find((item) => item.id === propertyFilter);
    const matchesProperty =
      propertyFilter === 'all' ||
      invite.assignments?.some(
        (item) =>
          item.listing.id === propertyFilter || property?.listingIds?.includes(item.listing.id),
      );
    return (
      matchesTab &&
      matchesSearch &&
      (roleFilter === 'all' || roleFilter === 'Agent') &&
      matchesProperty
    );
  });
  const togglePermission = (id: string) =>
    setPermissions((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  const toggleProperty = (id: string) =>
    setSelectedProperties((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  const selectedListingIds = () =>
    selectedProperties.flatMap(
      (propertyId) => properties.find((property) => property.id === propertyId)?.listingIds ?? [],
    );
  const selectedPropertyIds = () =>
    selectedProperties.flatMap(
      (propertyId) => properties.find((property) => property.id === propertyId)?.propertyIds ?? [],
    );
  const sendInvite = async () => {
    if (!email.trim()) {
      toast({ title: 'Official email is required', variant: 'destructive' });
      setStep(1);
      return;
    }
    if (scope === 'specific' && selectedProperties.length === 0) {
      toast({ title: 'Select at least one property', variant: 'destructive' });
      setStep(3);
      return;
    }
    setSending(true);
    try {
      await apiEndpoints.agentInvites.create({
        email: email.trim(),
        permissions,
        scope,
        listingIds: scope === 'specific' ? selectedListingIds() : [],
        propertyIds: scope === 'specific' ? selectedPropertyIds() : [],
      });
      toast({ title: 'Invitation sent', description: `Mandate invite sent to ${email.trim()}.` });
      setShowInvite(false);
      setStep(1);
      setEmail('');
      setName('');
      setPhone('');
      setSelectedProperties([]);
      await reload();
    } catch {
      toast({
        title: 'Could not send invitation',
        description: 'Check the email and try again.',
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };
  const revoke = async (id: string) => {
    if (!window.confirm('Revoke this agent mandate? Their assignments will be removed.')) return;
    try {
      await apiEndpoints.agentInvites.revoke(id);
      toast({ title: 'Mandate revoked' });
      await reload();
    } catch {
      toast({ title: 'Could not revoke mandate', variant: 'destructive' });
    }
  };
  const saveReassign = async () => {
    if (!reassignId) return;
    const invite = invites.find((item) => item.id === reassignId);
    if (!invite) return;
    const listingIds = reassignProperties.flatMap(
      (propertyId) => properties.find((property) => property.id === propertyId)?.listingIds ?? [],
    );
    const propertyIds = reassignProperties.flatMap(
      (propertyId) => properties.find((property) => property.id === propertyId)?.propertyIds ?? [],
    );
    if (!listingIds.length && !propertyIds.length) {
      toast({ title: 'Select at least one property', variant: 'destructive' });
      return;
    }
    try {
      await apiEndpoints.agentInvites.revoke(reassignId);
      await apiEndpoints.agentInvites.create({
        email: invite.email,
        permissions: invite.permissions || [],
        scope: 'specific',
        listingIds,
        propertyIds,
      });
      toast({ title: 'Property assignments updated' });
      setReassignId(null);
      await reload();
    } catch {
      toast({ title: 'Could not update assignments', variant: 'destructive' });
    }
  };
  const exportRoster = () => {
    const rows = [['Name', 'Email', 'Status', 'Properties', 'Invited']].concat(
      filtered.map((invite) => [
        invite.recipient?.fullName || 'Pending registration',
        invite.email,
        status(invite),
        String(invite.assignments?.length || 0),
        new Date(invite.createdAt).toLocaleDateString('en-NG'),
      ]),
    );
    const csv = rows
      .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'propatibox-agent-roster.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <header className="flex flex-col gap-4 border-b border-zinc-200 pb-6 dark:border-zinc-800 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">
            Agent management
          </h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportRoster}>
            <Download className="mr-2 h-4 w-4" />
            Export roster
          </Button>
          <Button size="sm" onClick={() => setShowInvite(true)}>
            <UserPlus className="mr-2 h-4 w-4" />
            Invite agent
          </Button>
        </div>
      </header>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total agents" value={counts.total} icon={Users} />
        <Stat label="Active agents" value={counts.active} icon={ShieldCheck} accent />
        <Stat label="Pending invitations" value={counts.pending} icon={Clock3} />
        <Stat label="Suspended agents" value={counts.suspended} icon={X} />
      </section>
      <div className="flex flex-wrap items-center gap-1 border-b border-zinc-200 dark:border-zinc-800">
        {(
          [
            ['all', 'All agents', counts.total],
            ['active', 'Active', counts.active],
            ['pending', 'Pending invitations', counts.pending],
            [
              'history',
              'Invitation history',
              latest.filter((item) => ['revoked', 'expired'].includes(status(item))).length,
            ],
          ] as const
        ).map(([value, label, count]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={cn(
              'border-b-2 px-3 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500',
              tab === value
                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-white',
            )}
          >
            {label}
            <span className="ml-2 text-xs text-zinc-400">{count}</span>
          </button>
        ))}
      </div>
      {showInvite ? (
        <InviteWorkflow
          step={step}
          setStep={setStep}
          name={name}
          setName={setName}
          email={email}
          setEmail={setEmail}
          phone={phone}
          setPhone={setPhone}
          role={role}
          setRole={(value) => {
            setRole(value);
            setPermissions(rolePresets[value]);
          }}
          permissions={permissions}
          togglePermission={togglePermission}
          scope={scope}
          setScope={setScope}
          properties={filteredProperties}
          selectedProperties={selectedProperties}
          toggleProperty={toggleProperty}
          propertySearch={propertySearch}
          setPropertySearch={setPropertySearch}
          sending={sending}
          onSend={sendInvite}
          onClose={() => setShowInvite(false)}
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950 md:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name or email"
                className="pl-9"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <option value="all">All classifications</option>
              <option value="Agent">Commercial agent</option>
            </select>
            <select
              value={propertyFilter}
              onChange={(event) => setPropertyFilter(event.target.value)}
              className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <option value="all">All properties</option>
              {properties.map((property) => (
                <option key={property.id} value={property.id}>
                  {property.title}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
            <div className="hidden grid-cols-[minmax(220px,1.5fr)_1fr_110px_150px_120px_40px] gap-4 border-b border-zinc-200 px-5 py-3 text-xs font-semibold text-zinc-400 dark:border-zinc-800 md:grid">
              <span>Agent</span>
              <span>Classification</span>
              <span>Properties</span>
              <span>Status</span>
              <span>Invited</span>
              <span />
            </div>
            {loading ? (
              <div className="p-10 text-center text-sm text-zinc-500">
                Refreshing agent directory…
              </div>
            ) : filtered.length === 0 ? (
              <EmptyDirectory onInvite={() => setShowInvite(true)} />
            ) : (
              filtered.map((invite) => (
                <AgentRow
                  key={invite.id}
                  invite={invite}
                  onOpen={() => setSelectedAgent(invite)}
                  onRevoke={() => revoke(invite.id)}
                  onReassign={() => {
                    setReassignId(invite.id);
                    setReassignProperties(
                      properties
                        .filter((property) =>
                          invite.assignments?.some((item) =>
                            property.listingIds?.includes(item.listing.id),
                          ),
                        )
                        .map((property) => property.id),
                    );
                  }}
                />
              ))
            )}
          </div>
          {selectedAgent && (
            <AgentDetails
              invite={selectedAgent}
              onClose={() => setSelectedAgent(null)}
              onRevoke={() => revoke(selectedAgent.id)}
            />
          )}
          {reassignId && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-zinc-900 dark:text-white">Property assignment</p>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Choose the listings this agent can manage.
                  </p>
                </div>
                <button onClick={() => setReassignId(null)} aria-label="Close assignment panel">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {properties.map((property) => (
                  <label
                    key={property.id}
                    className="flex items-center gap-2 rounded-md border border-emerald-200 bg-white p-3 text-sm dark:border-emerald-900 dark:bg-zinc-950"
                  >
                    <input
                      type="checkbox"
                      checked={reassignProperties.includes(property.id)}
                      onChange={() =>
                        setReassignProperties((current) =>
                          current.includes(property.id)
                            ? current.filter((id) => id !== property.id)
                            : [...current, property.id],
                        )
                      }
                      className="accent-emerald-600"
                    />
                    <span>
                      <span className="block font-medium">{property.title}</span>
                      <span className="text-xs text-zinc-500">{property.address}</span>
                    </span>
                  </label>
                ))}
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setReassignId(null)}>
                  Cancel
                </Button>
                <Button size="sm" onClick={saveReassign}>
                  Save assignments
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  icon: Icon,
  accent = false,
}: {
  label: string;
  value: number;
  icon: typeof Users;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-zinc-500">{label}</p>
        <Icon className={cn('h-4 w-4', accent ? 'text-emerald-600' : 'text-zinc-400')} />
      </div>
      <p
        className={cn(
          'mt-2 text-2xl font-semibold tabular-nums',
          accent ? 'text-emerald-600' : 'text-zinc-950 dark:text-white',
        )}
      >
        {value}
      </p>
    </div>
  );
}
function AgentRow({
  invite,
  onOpen,
  onRevoke,
  onReassign,
}: {
  invite: AgentInviteWithRelations;
  onOpen: () => void;
  onRevoke: () => void;
  onReassign: () => void;
}) {
  const current = status(invite);
  const label = invite.recipient?.fullName || 'Pending registration';
  return (
    <article className="grid gap-3 border-b border-zinc-100 px-4 py-4 last:border-0 dark:border-zinc-900 md:grid-cols-[minmax(220px,1.5fr)_1fr_110px_150px_120px_40px] md:items-center md:gap-4 md:px-5">
      <button
        onClick={onOpen}
        className="flex min-w-0 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
          {initials(label)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">{label}</p>
          <p className="truncate text-xs text-zinc-500">{invite.email}</p>
        </div>
      </button>
      <div className="text-sm text-zinc-600 dark:text-zinc-400">Commercial agent</div>
      <div className="text-sm text-zinc-600 dark:text-zinc-400">
        {invite.assignments?.length || 0}
      </div>
      <div>
        <span
          className={cn(
            'inline-flex rounded-md px-2 py-1 text-xs font-medium capitalize',
            current === 'active'
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
              : current === 'pending'
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400'
                : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400',
          )}
        >
          {current}
        </span>
      </div>
      <div className="text-xs text-zinc-500">
        {new Date(invite.createdAt).toLocaleDateString('en-NG')}
      </div>
      <div className="flex justify-end gap-1">
        <button
          onClick={onReassign}
          className="rounded-md p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-900"
          aria-label="Manage property assignments"
        >
          <Building2 className="h-4 w-4" />
        </button>
        {current !== 'revoked' && (
          <button
            onClick={onRevoke}
            className="rounded-md p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
            aria-label="Revoke mandate"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        )}
      </div>
    </article>
  );
}
function AgentDetails({
  invite,
  onClose,
  onRevoke,
}: {
  invite: AgentInviteWithRelations;
  onClose: () => void;
  onRevoke: () => void;
}) {
  return (
    <aside className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-emerald-600">Agent profile</p>
          <h2 className="mt-1 text-lg font-semibold text-zinc-950 dark:text-white">
            {invite.recipient?.fullName || 'Pending registration'}
          </h2>
          <p className="text-sm text-zinc-500">{invite.email}</p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close agent profile"
          className="rounded-md p-2 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <div>
          <p className="text-xs text-zinc-500">Mandate status</p>
          <p className="mt-1 text-sm font-medium capitalize">{status(invite)}</p>
        </div>
        <div>
          <p className="text-xs text-zinc-500">Assigned properties</p>
          <p className="mt-1 text-sm font-medium">{invite.assignments?.length || 0}</p>
        </div>
        <div>
          <p className="text-xs text-zinc-500">Invitation date</p>
          <p className="mt-1 text-sm font-medium">
            {new Date(invite.createdAt).toLocaleDateString('en-NG')}
          </p>
        </div>
      </div>
      <div className="mt-5">
        <p className="text-xs font-semibold text-zinc-500">Permissions</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {(invite.permissions || []).map((permission) => (
            <span
              key={permission}
              className="rounded-md bg-zinc-100 px-2 py-1 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400"
            >
                      {agentPermissionLabel(permission)}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-5 flex justify-end">
        <Button variant="outline" size="sm" onClick={onRevoke}>
          Revoke mandate
        </Button>
      </div>
    </aside>
  );
}
function EmptyDirectory({ onInvite }: { onInvite: () => void }) {
  return (
    <div className="p-12 text-center">
      <Users className="mx-auto h-8 w-8 text-zinc-300 dark:text-zinc-700" />
      <p className="mt-3 font-medium text-zinc-900 dark:text-white">No agents match this view</p>
      <p className="mt-1 text-sm text-zinc-500">
        Invite an agent to start building your property team.
      </p>
      <Button className="mt-4" size="sm" onClick={onInvite}>
        <UserPlus className="mr-2 h-4 w-4" />
        Invite agent
      </Button>
    </div>
  );
}

function InviteWorkflow({
  step,
  setStep,
  name,
  setName,
  email,
  setEmail,
  phone,
  setPhone,
  role,
  setRole,
  permissions,
  togglePermission,
  scope,
  setScope,
  properties,
  selectedProperties,
  toggleProperty,
  propertySearch,
  setPropertySearch,
  sending,
  onSend,
  onClose,
}: any) {
  const stepLabels = [
    'Agent information',
    'Role & permissions',
    'Property assignment',
    'Review & send',
  ];
  return (
    <section className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between border-b border-zinc-200 p-5 dark:border-zinc-800">
        <div>
          <p className="text-xs font-semibold text-emerald-600">New mandate</p>
          <h2 className="mt-1 text-lg font-semibold text-zinc-950 dark:text-white">
            Invite an agent
          </h2>
        </div>
        <button
          onClick={onClose}
          aria-label="Close invite workflow"
          className="rounded-md p-2 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="grid md:grid-cols-[180px_1fr_260px]">
        <nav className="border-b border-zinc-200 p-4 md:border-b-0 md:border-r dark:border-zinc-800">
          {stepLabels.map((label, index) => (
            <button
              key={label}
              onClick={() => setStep(index + 1)}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm',
                step === index + 1
                  ? 'bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
                  : 'text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-900',
              )}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full border text-xs">
                {index + 1}
              </span>
              {label}
            </button>
          ))}
        </nav>
        <div className="min-h-[390px] p-5 sm:p-7">
          {step === 1 && (
            <div className="space-y-4">
              <Field
                label="Full legal name"
                value={name}
                onChange={setName}
                placeholder="e.g. Adeola Adebayo"
              />
              <Field
                label="Official email"
                value={email}
                onChange={setEmail}
                placeholder="agent@agency.com"
                type="email"
                required
              />
              <Field
                label="Phone number"
                value={phone}
                onChange={setPhone}
                placeholder="Optional"
              />
              <p className="text-xs text-zinc-500">
                Name and phone are captured for the invitation preview. The current mandate API
                sends the official email and permission scope.
              </p>
            </div>
          )}
          {step === 2 && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-3">
                {(['Agent', 'Property Manager', 'Owner Co-Manager'] as Role[]).map((item) => (
                  <button
                    key={item}
                    onClick={() => setRole(item)}
                    className={cn(
                      'rounded-lg border p-3 text-left text-sm transition-colors',
                      role === item
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'border-zinc-200 hover:border-zinc-400 dark:border-zinc-800',
                    )}
                  >
                    <span className="font-semibold">
                      {item === 'Agent' ? 'Commercial agent' : item}
                    </span>
                    <span className="mt-1 block text-xs text-zinc-500">
                      {item === 'Agent'
                        ? 'Listings, inquiries and viewings.'
                        : item === 'Property Manager'
                          ? 'Operations and reporting.'
                          : 'Owner-level team access.'}
                    </span>
                  </button>
                ))}
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold text-zinc-900 dark:text-white">
                  Permissions
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {permissionOptions.map(([id, label, description]) => (
                    <label
                      key={id}
                      className="flex items-start gap-2 rounded-md border border-zinc-200 p-3 text-sm dark:border-zinc-800"
                    >
                      <input
                        type="checkbox"
                        checked={permissions.includes(id)}
                        onChange={() => togglePermission(id)}
                        className="mt-0.5 accent-emerald-600"
                      />
                      <span>
                        <span className="block font-medium text-zinc-900 dark:text-white">
                          {label}
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-zinc-500">
                          {description}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
          {step === 3 && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <button
                  onClick={() => setScope('all')}
                  className={cn(
                    'flex-1 rounded-lg border p-3 text-left text-sm',
                    scope === 'all'
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10'
                      : 'border-zinc-200 dark:border-zinc-800',
                  )}
                >
                  <span className="font-semibold">All current portfolio properties</span>
                  <span className="mt-1 block text-xs text-zinc-500">
                    The agent can work across your portfolio.
                  </span>
                </button>
                <button
                  onClick={() => setScope('specific')}
                  className={cn(
                    'flex-1 rounded-lg border p-3 text-left text-sm',
                    scope === 'specific'
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/10'
                      : 'border-zinc-200 dark:border-zinc-800',
                  )}
                >
                  <span className="font-semibold">Selected properties</span>
                  <span className="mt-1 block text-xs text-zinc-500">
                    Choose a focused assignment.
                  </span>
                </button>
              </div>
              {scope === 'specific' && (
                <>
                  <Input
                    value={propertySearch}
                    onChange={(event: any) => setPropertySearch(event.target.value)}
                    placeholder="Search properties"
                  />{' '}
                  <div className="max-h-52 space-y-2 overflow-auto">
                    {properties.map((property: PropertyItem) => (
                      <label
                        key={property.id}
                        className="flex items-center gap-3 rounded-md border border-zinc-200 p-3 text-sm dark:border-zinc-800"
                      >
                        <input
                          type="checkbox"
                          checked={selectedProperties.includes(property.id)}
                          onChange={() => toggleProperty(property.id)}
                          className="accent-emerald-600"
                        />
                        <span>
                          <span className="block font-medium">{property.title}</span>
                          <span className="text-xs text-zinc-500">{property.address}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-lg bg-zinc-50 p-4 dark:bg-zinc-900">
                <p className="text-xs font-semibold text-zinc-500">Invitation summary</p>
                <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-zinc-500">Agent</dt>
                    <dd className="font-medium">{name || 'Name added after acceptance'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500">Email</dt>
                    <dd className="font-medium">{email || 'Not added'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500">Classification</dt>
                    <dd className="font-medium">{role}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-500">Properties</dt>
                    <dd className="font-medium">
                      {scope === 'all'
                        ? 'All current portfolio properties'
                        : `${selectedProperties.length} selected`}
                    </dd>
                  </div>
                </dl>
              </div>
              <p className="text-sm text-zinc-500">
                The invitation will expire according to the existing mandate policy. You can revoke
                access later from the directory.
              </p>
            </div>
          )}
          <div className="mt-8 flex justify-between border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <Button variant="ghost" onClick={step === 1 ? onClose : () => setStep(step - 1)}>
              <ChevronLeft className="mr-1 h-4 w-4" />
              {step === 1 ? 'Cancel' : 'Back'}
            </Button>
            {step < 4 ? (
              <Button onClick={() => setStep(step + 1)}>
                Continue
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={onSend} disabled={sending}>
                <Send className="mr-2 h-4 w-4" />
                {sending ? 'Sending…' : 'Send mandate invite'}
              </Button>
            )}
          </div>
        </div>
        <aside className="border-t border-zinc-200 bg-zinc-50/70 p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
          <p className="text-xs font-semibold text-zinc-500">At a glance</p>
          <div className="mt-4 space-y-3 text-sm">
            <p>
              <span className="block text-xs text-zinc-500">Role</span>
              {role}
            </p>
            <p>
              <span className="block text-xs text-zinc-500">Permissions</span>
              {permissions.length} selected
            </p>
            <p>
              <span className="block text-xs text-zinc-500">Assignment</span>
              {scope === 'all' ? 'Portfolio-wide' : `${selectedProperties.length} properties`}
            </p>
            <p className="flex items-center gap-2 text-xs text-zinc-500">
              <Mail className="h-3.5 w-3.5" />
              Secure email invitation
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
      {label}
      {required && <span className="text-emerald-600"> *</span>}
      <Input
        className="mt-1.5"
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}
