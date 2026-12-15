'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';
import { WorkspaceHeading } from '../EstateWorkspace';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Send,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Mail,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useOrganizationListings } from '@/hooks/useOrganizations';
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

const MANAGER_PRESET_OPTIONS: Array<{ id: Exclude<Preset, 'custom'>; label: string; description: string }> =
  [
    {
      id: 'limited',
      label: 'Limited access',
      description: 'Read-only operational context for a new team member.',
    },
    {
      id: 'operations',
      label: 'Operations manager',
      description: 'Resident, lease, maintenance and inspection workflow.',
    },
    {
      id: 'finance',
      label: 'Finance access',
      description: 'Payment records, invoices and financial reporting.',
    },
    {
      id: 'full',
      label: 'Full property management',
      description: 'All manager permissions, including sensitive actions.',
    },
  ];

const OWNER_PRESET_OPTIONS: Array<{ id: Exclude<Preset, 'custom'>; label: string; description: string }> = [
  {
    id: 'limited',
    label: 'Owner overview',
    description: 'Property, occupancy and maintenance visibility.',
  },
  {
    id: 'finance',
    label: 'Owner finance',
    description: 'Statements, collections and expenditure visibility.',
  },
];

const scopes: { id: Scope; label: string; description: string }[] = [
  { id: 'current', label: 'All current properties', description: 'Exclude future additions.' },
  { id: 'selected', label: 'Selected properties', description: 'Choose individual properties.' },
  {
    id: 'future',
    label: 'Current and future properties',
    description: 'Include new properties automatically.',
  },
];

function Choice({
  selected,
  onClick,
  icon,
  title,
  description,
}: {
  selected: boolean;
  onClick: () => void;
  icon?: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className="ew-choice">
      <span>
        {icon}
        {title}
        <i>{selected && <Check size={13} strokeWidth={3} />}</i>
      </span>
      <small>{description}</small>
    </button>
  );
}

function PermissionGroups({
  groups,
  selected,
  onToggle,
  onToggleGroup,
}: {
  groups: PermissionGroup[];
  selected: string[];
  onToggle: (permissionId: string) => void;
  onToggleGroup: (group: PermissionGroup) => void;
}) {
  const copyText = useTranslations();
  const [open, setOpen] = useState<string[]>([]);
  return (
    <div className="ew-permissions">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <strong>{selected.length} permissions enabled</strong>
        <div className="flex gap-3">
          <button type="button" className="ew-link" onClick={() => setOpen(groups.map((g) => g.id))}>
            Expand all
          </button>
          <button type="button" className="ew-link" onClick={() => setOpen([])}>
            Collapse all
          </button>
        </div>
      </div>
      {groups.map((group) => {
        const count = group.permissions.filter((item) => selected.includes(item.id)).length;
        const expanded = open.includes(group.id);
        return (
          <div className="border-t border-border" key={group.id}>
            <button
              type="button"
              aria-expanded={expanded}
              className="ew-group"
              onClick={() => setOpen(expanded ? open.filter((id) => id !== group.id) : [...open, group.id])}
            >
              {group.label}
              <span>
                {count} / {group.permissions.length}
              </span>
              <ChevronDown size={16} className={expanded ? 'rotate-180' : ''} />
            </button>
            {expanded && (
              <div className="space-y-1 pb-3">
                <div className="flex flex-wrap justify-between gap-2 pb-2 text-xs text-muted-foreground">
                  {group.description}
                  <button type="button" className="ew-link" onClick={() => onToggleGroup(group)}>
                    {count === group.permissions.length ? copyText('common.clear') : 'Select all'}
                  </button>
                </div>
                {group.permissions.map((permission) => (
                  <label
                    key={permission.id}
                    className="flex cursor-pointer items-start gap-3 rounded-lg p-3 hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(permission.id)}
                      onChange={() => onToggle(permission.id)}
                      className="mt-0.5 shrink-0 rounded border-border text-primary"
                    />
                    <span>
                      <strong>{permission.label}</strong>
                      {permission.sensitive && <span className="ew-warning ml-2">Sensitive</span>}
                      <small className="block text-xs leading-5 text-muted-foreground">
                        {permission.description}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PropertyPicker({
  properties,
  loading,
  query,
  selectedIds,
  onQueryChange,
  onToggle,
  onRemove,
  ownerMode,
}: {
  properties: PropertyOption[];
  loading: boolean;
  query: string;
  selectedIds: string[];
  onQueryChange: (value: string) => void;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  ownerMode?: boolean;
}) {
  const copyText = useTranslations();

  const filtered = properties.filter((property) =>
    `${property.title} ${property.address} ${property.city || ''} ${property.state || ''}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );
  return (
    <div className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          aria-label="Search properties"
          placeholder="Search properties by name or location"
          className="h-10 w-full rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
        />
      </div>
      {selectedIds.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {selectedIds.map((id) => {
            const property = properties.find((item) => item.id === id);
            return (
              <span
                key={id}
                className="inline-flex max-w-full items-center gap-2 rounded-md bg-emerald-100 px-2.5 py-1.5 text-xs font-medium text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"
              >
                <span className="max-w-[220px] truncate">
                  {property?.title || copyText('operations.selectedProperty')}
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(id)}
                  className="rounded p-0.5 hover:bg-emerald-200 dark:hover:bg-emerald-500/20"
                  aria-label={copyText('workflow.remove', {
                    value: property?.title || 'selected property',
                  })}
                >
                  <span aria-hidden="true">×</span>
                </button>
              </span>
            );
          })}
        </div>
      )}
      <div className="mt-3 overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {loading ? (
          <div className="flex items-center gap-2 px-3 py-4 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            {copyText('discovery.loadingProperties')}
          </div>
        ) : properties.length === 0 ? (
          <div className="px-4 py-5">
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              No properties have been added yet.
            </p>
            <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
              Add a property to your portfolio before assigning property-specific access.
            </p>
            <Link
              href="/dashboard/estate-manager/listings/new"
              className="mt-3 inline-flex text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
            >
              Add a property <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-4 py-5 text-sm text-zinc-500 dark:text-zinc-400">
            No properties match “{query}”.
          </p>
        ) : (
          <div className="max-h-64 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
            {filtered.map((property) => {
              const checked = selectedIds.includes(property.id);
              return (
                <label
                  key={property.id}
                  className="flex cursor-pointer items-center gap-3 px-3 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(property.id)}
                    className="h-4 w-4 rounded border-zinc-300 text-emerald-700 focus:ring-emerald-600 dark:border-zinc-600 dark:bg-zinc-900"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-zinc-900 dark:text-white">
                      {property.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {property.address}
                      {property.city ? ` · ${property.city}` : ''}
                    </span>
                  </span>
                  {checked && <Check className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-300" />}
                </label>
              );
            })}
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
        {ownerMode
          ? 'Owner invitations are tied to the selected ownership record.'
          : `${selectedIds.length} ${selectedIds.length === 1 ? 'property' : 'properties'} selected`}
      </p>
    </div>
  );
}

export default function InvitePropertyManagerPage() {
  const copyText = useTranslations();
  const { organization } = useActiveOrganization();
  const [version, setVersion] = useState(0);
  if (!organization)
    return (
      <div className="em-work">
        <WorkspaceHeading
          title="Invite team member"
          description="Create an organization before adding team members."
        >
          <Link className="ew-button ew-primary" href="/dashboard/estate-manager/organizations/new">
            {copyText('workspace.createOrganization')}
          </Link>
        </WorkspaceHeading>
      </div>
    );
  return (
    <InvitationForm
      key={organization.id + ':' + version}
      orgId={organization.id}
      orgName={organization.name}
      onRestart={() => setVersion(version + 1)}
    />
  );
}

function InvitationForm({
  orgId,
  orgName,
  onRestart,
}: {
  orgId: string;
  orgName: string;
  onRestart: () => void;
}) {
  const copyText = useTranslations();
  const { toast } = useToast();
  const emailCheck = useRef(0);
  const inviteUrl = `/api/dashboard/estate-manager/property-manager-invites?orgId=${encodeURIComponent(orgId)}`;
  const {
    data: listingsData,
    isLoading: listingsLoading,
    isError: listingsError,
    refetch,
  } = useOrganizationListings(orgId, { limit: 100 }, Boolean(orgId));
  const [inviteType, setInviteType] = useState<InviteType>('manager');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [scope, setScope] = useState<Scope>('current');
  const [propertyQuery, setPropertyQuery] = useState('');
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<string[]>([]);
  const [managerPermissions, setManagerPermissions] = useState<string[]>([
    ...MANAGER_PERMISSION_PRESETS.limited,
  ]);
  const [ownerPermissions, setOwnerPermissions] = useState<string[]>([...OWNER_PERMISSION_PRESETS.limited]);
  const [managerPreset, setManagerPreset] = useState<Preset>('limited');
  const [ownerPreset, setOwnerPreset] = useState<Preset>('limited');
  const [emailError, setEmailError] = useState('');
  const [emailStatus, setEmailStatus] = useState<{ state: EmailStatus; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [success, setSuccess] = useState<{ count: number; role: InviteType; email: string } | null>(null);

  const properties = useMemo<PropertyOption[]>(
    () =>
      ((listingsData?.data || []) as Array<{ listing?: PropertyOption } | PropertyOption>)
        .map((entry) => {
          const listing = 'listing' in entry && entry.listing ? entry.listing : (entry as PropertyOption);
          return {
            id: listing.id,
            title: listing.title,
            address: listing.address || 'Address not available',
            city: listing.city,
            state: listing.state,
            status: listing.status,
          };
        })
        .filter((property) => Boolean(property.id && property.title)),
    [listingsData?.data]
  );

  const isOwner = inviteType === 'owner';
  const permissionGroups = isOwner ? OWNER_PERMISSION_GROUPS : MANAGER_PERMISSION_GROUPS;
  const permissions = isOwner ? ownerPermissions : managerPermissions;
  const preset = isOwner ? ownerPreset : managerPreset;
  const presetOptions = isOwner ? OWNER_PRESET_OPTIONS : MANAGER_PRESET_OPTIONS;
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const selectedProperties = properties.filter((property) => selectedPropertyIds.includes(property.id));
  const requiresPropertySelection = isOwner || scope === 'selected';
  const hasValidScope = !requiresPropertySelection || selectedPropertyIds.length > 0;
  const blockedEmailStatus =
    !isOwner && (emailStatus?.state === 'active' || emailStatus?.state === 'pending');
  const canSubmit = Boolean(
    orgId &&
    validEmail &&
    !emailError &&
    !blockedEmailStatus &&
    permissions.length > 0 &&
    hasValidScope &&
    !listingsLoading &&
    !submitting
  );

  const setRole = (nextRole: InviteType) => {
    if (inviteType === nextRole) return;
    emailCheck.current++;
    setInviteType(nextRole);
    setSubmitError('');
    setEmailStatus(null);
    setScope(nextRole === 'owner' ? 'selected' : 'current');
  };

  const checkEmail = async () => {
    const requestId = ++emailCheck.current;
    const nextEmail = email.trim().toLowerCase();
    if (!nextEmail) {
      setEmailError('Enter an email address.');
      return;
    }
    if (!validEmail) {
      setEmailError('Enter a valid email address.');
      return;
    }
    setEmailError('');
    if (isOwner || !orgId) return;
    try {
      const response = await fetch(`${inviteUrl}&email=${encodeURIComponent(nextEmail)}`);
      const json = await response.json();
      if (!response.ok || requestId !== emailCheck.current) return;
      const state = json?.data?.status as EmailStatus;
      const messages: Record<EmailStatus, string> = {
        available: 'No PropatiBox account is linked yet. They’ll be guided through account creation.',
        registered: 'This email already has a PropatiBox account and can accept immediately.',
        pending: 'An invitation is already pending for this email address.',
        active: 'This person is already an active workspace member.',
        expired: 'A previous invitation expired. A new invitation can be sent.',
      };
      if (state) setEmailStatus({ state, message: messages[state] });
      return state;
    } catch {
      /* The submit endpoint remains the source of truth. */
    }
  };

  const togglePermission = (permissionId: string) => {
    const update = (current: string[]) =>
      current.includes(permissionId)
        ? current.filter((id) => id !== permissionId)
        : [...current, permissionId];
    if (isOwner) {
      setOwnerPermissions(update);
      setOwnerPreset('custom');
    } else {
      setManagerPermissions(update);
      setManagerPreset('custom');
    }
  };

  const applyPreset = (nextPreset: Exclude<Preset, 'custom'>) => {
    if (isOwner) {
      const next =
        nextPreset === 'finance' ? OWNER_PERMISSION_PRESETS.finance : OWNER_PERMISSION_PRESETS.limited;
      setOwnerPermissions([...next]);
      setOwnerPreset(nextPreset);
    } else {
      const next = MANAGER_PERMISSION_PRESETS[nextPreset];
      setManagerPermissions([...next]);
      setManagerPreset(nextPreset);
    }
  };

  const toggleGroup = (group: PermissionGroup) => {
    const ids = group.permissions.map((permission) => permission.id);
    const allSelected = ids.every((id) => permissions.includes(id));
    const next = allSelected
      ? permissions.filter((permission) => !ids.includes(permission))
      : [...new Set([...permissions, ...ids])];
    if (isOwner) {
      setOwnerPermissions(next);
      setOwnerPreset('custom');
    } else {
      setManagerPermissions(next);
      setManagerPreset('custom');
    }
  };

  const toggleProperty = (id: string) =>
    setSelectedPropertyIds((current) =>
      current.includes(id) ? current.filter((propertyId) => propertyId !== id) : [...current, id]
    );

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const status = await checkEmail();
      if (status === 'pending' || status === 'active') return;
      if (isOwner) {
        const results = await Promise.all(
          selectedPropertyIds.map(async (listingId) => {
            const response = await fetch(`/api/orgs/${encodeURIComponent(orgId)}/owner-invites`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                email: email.trim(),
                listingId,
                permissions: ownerPermissions,
                message: message.trim() || undefined,
              }),
            });
            const json = await response.json();
            if (!response.ok) throw new Error(json.error || 'We could not send the ownership invitation.');
            return json;
          })
        );
        setSuccess({ count: results.length, role: 'owner', email: email.trim() });
      } else {
        const response = await fetch(inviteUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim(),
            permissions: managerPermissions,
            scope,
            propertyIds: selectedPropertyIds,
            includeFutureProperties: scope === 'future',
            message: message.trim() || undefined,
          }),
        });
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || 'We could not send the invitation.');
        setSuccess({ count: 1, role: 'manager', email: email.trim() });
      }
      toast({ title: 'Invitation sent', description: `The invitation has been sent to ${email.trim()}.` });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'We could not send the invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  const sensitive = permissionGroups
    .flatMap((group) => group.permissions)
    .filter((permission) => permission.sensitive && permissions.includes(permission.id));
  const scopeLabel = requiresPropertySelection
    ? copyText('workflow.selected', { value: selectedPropertyIds.length })
    : scopes.find((option) => option.id === scope)?.label;
  const issues = blockedEmailStatus
    ? 'Resolve the existing invitation before sending.'
    : !hasValidScope
      ? 'Select at least one property.'
      : !permissions.length
        ? 'Select at least one permission.'
        : !validEmail
          ? 'Enter a valid email address to send the invitation.'
          : '';

  if (success)
    return (
      <div className="em-work">
        <section className="ew-panel ew-empty">
          <CheckCircle2 size={40} className="text-primary" />
          <h1>Invitation confirmed</h1>
          <p>
            {success.count > 1 ? `${success.count} ownership invitations were` : 'An invitation was'}{' '}
            created for <strong>{success.email}</strong>. Access starts once they accept.
          </p>
          <div className="em-actions">
            <Link className="ew-button" href="/dashboard/estate-manager/organizations">
              {copyText('navigation.organization')}
            </Link>
            <button className="ew-button ew-primary" onClick={onRestart}>
              Invite another
            </button>
          </div>
        </section>
      </div>
    );

  return (
    <div className="em-work">
      <WorkspaceHeading
        title="Invite team member"
        description={`Choose who can access ${orgName} and what they can do.`}
      />
      <form onSubmit={submit} className="ew-split">
        <fieldset disabled={submitting} className="min-w-0 space-y-5">
          <section className="ew-panel ew-pad">
            <h2>
              <span className="ew-step">1</span>
              {copyText('operations.invitationDetails')}
            </h2>
            <div role="group" aria-label="Invite as" className="ew-options">
              <Choice
                selected={!isOwner}
                onClick={() => setRole('manager')}
                icon={<Building2 size={19} />}
                title={copyText('operations.propertyManager')}
                description="Manage tenants, leases and maintenance for assigned properties."
              />
              <Choice
                selected={isOwner}
                onClick={() => setRole('owner')}
                icon={<UserRound size={19} />}
                title={copyText('common.propertyOwner')}
                description="View owned properties, performance and financial records."
              />
            </div>
            <label className="ew-label" htmlFor="invite-email">
              {copyText('authentication.emailAddress')} *
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={17} />
              <input
                id="invite-email"
                type="email"
                required
                value={email}
                onChange={(event) => {
                  emailCheck.current++;
                  setEmail(event.target.value);
                  setEmailStatus(null);
                  setEmailError('');
                  setSubmitError('');
                }}
                onBlur={checkEmail}
                placeholder="name@company.com"
                autoComplete="email"
                aria-invalid={Boolean(emailError)}
                aria-describedby="invite-hint"
                className="h-11 w-full border pl-10 pr-3"
              />
            </div>
            <p
              id="invite-hint"
              aria-live="polite"
              className={cn(
                'mt-2 text-xs',
                emailError
                  ? 'text-destructive'
                  : blockedEmailStatus
                    ? 'ew-warning'
                    : 'text-muted-foreground'
              )}
            >
              {emailError || emailStatus?.message || 'New users can create an account when they accept.'}
            </p>
            <label htmlFor="invite-message" className="ew-label">
              Personal message <small>{copyText('common.optional')}</small>
            </label>
            <textarea
              id="invite-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={1000}
              placeholder="Add a note about this invitation…"
              rows={3}
              className="w-full resize-y border p-3"
            />
            <p className="text-right text-xs text-muted-foreground">{message.length}/1,000</p>
          </section>
          <section className="ew-panel ew-pad">
            <h2>
              <span className="ew-step">2</span>Access &amp; permissions
            </h2>
            <p className="mt-2 text-muted-foreground">
              {isOwner
                ? 'Owner access is separate from management permissions.'
                : 'Choose a preset, then adjust individual permissions below.'}
            </p>
            <div className="ew-options">
              {presetOptions.map((option) => (
                <Choice
                  key={option.id}
                  selected={preset === option.id}
                  onClick={() => applyPreset(option.id)}
                  title={option.label}
                  description={option.description}
                />
              ))}
            </div>
            {preset === 'custom' && (
              <p className="ew-tag mt-3">{copyText('operations.customPermissions')}</p>
            )}
            {sensitive.length > 0 && (
              <p className="ew-warning mt-4">
                <AlertTriangle size={16} className="mr-1 inline" />
                Sensitive permissions include {sensitive.map((item) => item.label.toLowerCase()).join(', ')}
                .
              </p>
            )}
            <PermissionGroups
              key={inviteType}
              groups={permissionGroups}
              selected={permissions}
              onToggle={togglePermission}
              onToggleGroup={toggleGroup}
            />
          </section>
          <section className="ew-panel ew-pad">
            <h2>
              <span className="ew-step">3</span>Property access
            </h2>
            {isOwner ? (
              <p className="mt-2 text-muted-foreground">
                Select properties with an existing ownership record. This invitation does not create
                ownership.
              </p>
            ) : (
              <div className="ew-options ew-scope">
                {scopes.map((option) => (
                  <Choice
                    key={option.id}
                    selected={scope === option.id}
                    onClick={() => setScope(option.id)}
                    title={option.label}
                    description={option.description}
                  />
                ))}
              </div>
            )}
            {listingsError ? (
              <p role="alert" className="mt-4">
                Could not load properties.{' '}
                <button type="button" className="ew-link" onClick={() => refetch()}>
                  {copyText('common.retry')}
                </button>
              </p>
            ) : requiresPropertySelection ? (
              <PropertyPicker
                properties={properties}
                loading={listingsLoading}
                query={propertyQuery}
                selectedIds={selectedPropertyIds}
                onQueryChange={setPropertyQuery}
                onToggle={toggleProperty}
                onRemove={toggleProperty}
                ownerMode={isOwner}
              />
            ) : (
              !listingsLoading &&
              !properties.length && (
                <p className="mt-4 text-muted-foreground">
                  No properties have been added yet.{' '}
                  <Link className="ew-link" href="/dashboard/estate-manager/listings/new">
                    Add a property
                  </Link>
                </p>
              )
            )}
          </section>
        </fieldset>
        <aside className="ew-panel ew-review">
          <header className="ew-section-head">
            <h2>Review invitation</h2>
            <ShieldCheck size={20} />
          </header>
          <div className="ew-pad">
            <dl>
              <div>
                <dt>Invitee</dt>
                <dd>{email || copyText('common.notSet')}</dd>
              </div>
              <div>
                <dt>{copyText('common.role')}</dt>
                <dd>
                  {isOwner ? copyText('common.propertyOwner') : copyText('operations.propertyManager')}
                </dd>
              </div>
              <div>
                <dt>Preset</dt>
                <dd>
                  {preset === 'custom'
                    ? copyText('operations.customPermissions')
                    : presetOptions.find((option) => option.id === preset)?.label}
                </dd>
              </div>
              <div>
                <dt>{copyText('operations.permissions')}</dt>
                <dd>{permissions.length} enabled</dd>
              </div>
              <div>
                <dt>Sensitive access</dt>
                <dd className={sensitive.length ? 'ew-warning' : ''}>{sensitive.length || 'None'}</dd>
              </div>
              <div>
                <dt>Property scope</dt>
                <dd>{scopeLabel}</dd>
              </div>
            </dl>
            {requiresPropertySelection && selectedProperties.length > 0 && (
              <ul
                aria-label={copyText('navigation.assignedProperties')}
                className="mt-2 space-y-1 text-right text-xs text-muted-foreground"
              >
                {selectedProperties.slice(0, 4).map((property) => (
                  <li key={property.id}>{property.title}</li>
                ))}
                {selectedProperties.length > 4 && <li>+{selectedProperties.length - 4} more</li>}
              </ul>
            )}
            <p className="my-4 text-xs leading-5 text-muted-foreground">
              Access starts when the recipient accepts the invitation.
            </p>
            {submitError && (
              <p role="alert" className="mb-3 text-destructive">
                {submitError}
              </p>
            )}
            <button type="submit" disabled={!canSubmit} className="ew-button ew-primary w-full">
              {submitting ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}
              {submitting
                ? 'Sending invitation…'
                : isOwner
                  ? 'Send ownership invitation'
                  : 'Send invitation'}
            </button>
            {issues && <p className="mt-2 text-center text-xs text-muted-foreground">{issues}</p>}
            <Link
              className="ew-link mt-4 w-full justify-center"
              href="/dashboard/estate-manager/organizations"
            >
              {copyText('common.cancel')}
            </Link>
          </div>
        </aside>
      </form>
    </div>
  );
}
