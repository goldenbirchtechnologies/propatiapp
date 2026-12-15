'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  Plus,
  Wrench,
  ChevronDown,
} from 'lucide-react';
import { OpsBadge, formatDate, type OpsTone } from '../_ops-ui';
import {
  AgentPageHeader,
  AgentSummary,
  AgentStatCard,
  AssignmentsLink,
  Blank,
  ClearResults,
  Pagination,
  ops,
  ToolbarSearch,
  ToolbarSelect,
  exportRecords,
} from '../_lib/operations';

export type MaintenanceTicketRow = {
  id: string;
  reference?: string | null;
  resolutionDueAt?: string | null;
  title: string;
  description: string | null;
  category: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'assigned' | 'in_progress' | 'resolved' | 'closed';
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  listing: { id: string; title: string; address: string; area: string } | null;
  raisedBy: { id: string; fullName: string; email: string; phone: string | null } | null;
  assignedTo: { id: string; fullName: string } | null;
  photoCount: number;
};

export type MaintenancePropertyOption = {
  id: string;
  title: string;
  address: string;
  area: string;
};

const PRIORITY_META: Record<MaintenanceTicketRow['priority'], { label: string; tone: OpsTone }> = {
  urgent: { label: 'Emergency', tone: 'danger' },
  high: { label: 'High', tone: 'warning' },
  medium: { label: 'Medium', tone: 'neutral' },
  low: { label: 'Routine', tone: 'neutral' },
};

const STATUS_META: Record<MaintenanceTicketRow['status'], { label: string; tone: OpsTone }> = {
  open: { label: 'Open', tone: 'neutral' },
  assigned: { label: 'Assigned', tone: 'info' },
  in_progress: { label: 'In Progress', tone: 'primary' },
  resolved: { label: 'Resolved', tone: 'success' },
  closed: { label: 'Closed', tone: 'neutral' },
};

const CATEGORY_LABEL: Record<string, string> = {
  plumbing: 'Plumbing & Water',
  electrical: 'Electrical & Power',
  structural: 'Civil & Structural',
  security: 'Access Control & Security',
  cleaning: 'Cleaning & Sanitation',
  other: 'General Works',
};

const PAGE_SIZE = 8;

export default function AgentMaintenanceClient({
  initialTickets,
  properties,
}: {
  initialTickets: MaintenanceTicketRow[];
  properties: MaintenancePropertyOption[];
}) {
  const copyText = useTranslations();

  const [query, setQuery] = useState('');
  const [propertyId, setPropertyId] = useState('all');
  const [priority, setPriority] = useState('all');
  const [category, setCategory] = useState('all');
  const [statusTab, setStatusTab] = useState('all');
  const [page, setPage] = useState(1);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNewTicket, setShowNewTicket] = useState(false);

  const counts = useMemo(() => {
    const by = (pred: (t: MaintenanceTicketRow) => boolean) => initialTickets.filter(pred).length;
    return {
      all: initialTickets.length,
      open: by((t) => t.status === 'open' || t.status === 'assigned'),
      inProgress: by((t) => t.status === 'in_progress'),
      resolved: by((t) => t.status === 'resolved' || t.status === 'closed'),
    };
  }, [initialTickets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialTickets.filter((t) => {
      if (statusTab === 'open' && !(t.status === 'open' || t.status === 'assigned')) return false;
      if (statusTab === 'in_progress' && t.status !== 'in_progress') return false;
      if (statusTab === 'resolved' && !(t.status === 'resolved' || t.status === 'closed'))
        return false;
      if (propertyId !== 'all' && t.listing?.id !== propertyId) return false;
      if (priority !== 'all' && t.priority !== priority) return false;
      if (category !== 'all' && t.category !== category) return false;
      if (!q) return true;
      return [
        t.id,
        t.reference,
        t.title,
        t.description ?? '',
        t.listing?.title ?? '',
        t.listing?.address ?? '',
        t.raisedBy?.fullName ?? '',
        t.assignedTo?.fullName ?? '',
        CATEGORY_LABEL[t.category] ?? t.category,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [initialTickets, query, propertyId, priority, category, statusTab]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function reset() {
    setStatusTab('all');
    setQuery('');
    setPropertyId('all');
    setPriority('all');
    setCategory('all');
    setPage(1);
  }
  const busy = pending || saving;
  async function save(path: string, body: Record<string, string>) {
    setError('');
    setSaving(true);
    try {
      const response = await fetch('/api/maintenance' + path, {
        method: path ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not save this request.');
      if (!path) {
        reset();
        setShowNewTicket(false);
        setSelectedId(result.data.id);
      }
      startTransition(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save this request.');
    } finally {
      setSaving(false);
    }
  }

  function createTicket(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) || '').trim();
    if (value('title').length < 5 || value('description').length < 10) {
      setError('Enter at least 5 characters for the title and 10 for the description.');
      return;
    }
    void save('', {
      title: value('title'),
      description: value('description'),
      listingId: value('listingId'),
      category: value('category'),
      priority: value('priority'),
      additionalInstructions: value('unit'),
    });
  }
  function exportTickets() {
    exportRecords('maintenance', [
      [
        'Reference',
        'Property',
        'Issue',
        'Category',
        'Priority',
        'Status',
        'Assigned to',
        'Created',
        'Deadline',
        'Resolved',
      ],
      ...filtered.map((t) => [
        t.reference || t.id,
        t.listing?.title || '',
        t.title,
        t.category,
        t.priority,
        t.status,
        t.assignedTo?.fullName || '',
        t.createdAt,
        t.resolutionDueAt || '',
        t.resolvedAt || '',
      ]),
    ]);
  }
  const categories = Object.entries(CATEGORY_LABEL).map(([value, label]) => ({ value, label }));
  const priorities = Object.entries(PRIORITY_META).map(([value, { label }]) => ({ value, label }));
  const filterBy = (change: (value: string) => void) => (value: string) => {
    change(value);
    setPage(1);
  };
  return (
    <div className={ops.page}>
      <AgentPageHeader
        title={copyText('navigation.maintenance')}
        description="Log repairs, check priorities and follow up on open requests."
        actions={
          <>
            {!!counts.all && (
              <button className={ops.secondary} disabled={!filtered.length} onClick={exportTickets}>
                <Download />
                {copyText('common.exportCsv')}
              </button>
            )}
            {!!properties.length && !showNewTicket && (
              <button
                className={ops.primary}
                disabled={busy}
                onClick={() => {
                  setError('');
                  setShowNewTicket(true);
                  setSelectedId(null);
                }}
              >
                <Plus />
                {copyText('navigation.newRequest')}
              </button>
            )}
          </>
        }
      />
      <AgentSummary label="Maintenance summary">
        <AgentStatCard
          label="Open or assigned"
          value={counts.open}
          icon={<ClipboardList />}
          accent="amber"
        />
        <AgentStatCard label={copyText('common.inProgress')} value={counts.inProgress} icon={<Wrench />} />
        <AgentStatCard label="Resolved or closed" value={counts.resolved} icon={<CheckCircle2 />} />
        <AgentStatCard label={copyText('navigation.properties')} value={properties.length} icon={<Building2 />} />
      </AgentSummary>
      {showNewTicket && (
        <section className={ops.panel}>
          <div className={ops.top}>
            <h2>{copyText('operations.newMaintenanceRequest')}</h2>
          </div>
          <form onSubmit={createTicket} className={ops.form}>
            <label>
              {copyText('common.property')}
              <select required name="listingId">
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Unit or floor (optional)
              <input name="unit" maxLength={200} placeholder="Flat 4B" />
            </label>
            <label>
              {copyText('common.category')}
              <select name="category">
                {categories.map((item) => (
                  <option value={item.value} key={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {copyText('common.priority')}
              <select name="priority" defaultValue="medium">
                {priorities.map((item) => (
                  <option value={item.value} key={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-full">
              {copyText('workspace.issueTitle')}
              <input
                name="title"
                required
                minLength={5}
                maxLength={200}
                placeholder="Leaking kitchen tap"
              />
            </label>
            <label className="col-span-full">
              {copyText('common.description')}
              <textarea
                name="description"
                required
                minLength={10}
                maxLength={5000}
                rows={3}
                placeholder="Describe the problem and where to find it."
              />
            </label>
            {error && (
              <p className="col-span-full" role="alert">
                {error}
              </p>
            )}
            <div className="col-span-full flex flex-wrap justify-end gap-2">
              <button
                className={ops.secondary}
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setShowNewTicket(false);
                }}
              >
                {copyText('common.cancel')}
              </button>
              <button className={ops.primary} disabled={busy}>
                {busy ? copyText('common.saving') : copyText('workspace.createRequest')}
              </button>
            </div>
          </form>
        </section>
      )}
      {!showNewTicket && error && <p role="alert">{error}</p>}
      <section className={ops.panel} aria-label={copyText('navigation.maintenanceRequests')}>
        {!counts.all ? (
          <Blank
            title={copyText('operations.noMaintenanceRequestsYet')}
            icon={Wrench}
            action={!properties.length && <AssignmentsLink />}
          >
            {properties.length
              ? 'Create a request to start tracking a repair.'
              : 'To log a repair, ask the property owner to enable maintenance on your assignment.'}
          </Blank>
        ) : (
          <>
            <div className={ops.top}>
              <h2>
                {copyText('navigation.requests')} <span>{filtered.length}</span>
              </h2>
              <ToolbarSelect
                ariaLabel="Request status"
                value={statusTab}
                onChange={filterBy(setStatusTab)}
                options={[
                  { value: 'all', label: 'All statuses' },
                  { value: 'open', label: 'Open or assigned' },
                  { value: 'in_progress', label: 'In progress' },
                  { value: 'resolved', label: 'Resolved or closed' },
                ]}
              />
            </div>
            <div className={ops.tools}>
              <ToolbarSearch
                value={query}
                onChange={filterBy(setQuery)}
                placeholder={copyText('operations.searchRequests')}
              />
              <ToolbarSelect
                ariaLabel="Property"
                value={propertyId}
                onChange={filterBy(setPropertyId)}
                options={[
                  { value: 'all', label: 'All properties' },
                  ...properties.map((p) => ({ value: p.id, label: p.title })),
                ]}
              />
              <ToolbarSelect
                ariaLabel="Priority"
                value={priority}
                onChange={filterBy(setPriority)}
                options={[{ value: 'all', label: 'All priorities' }, ...priorities]}
              />
              <ToolbarSelect
                ariaLabel="Category"
                value={category}
                onChange={filterBy(setCategory)}
                options={[{ value: 'all', label: 'All categories' }, ...categories]}
              />
            </div>
            {!pageRows.length ? (
              <ClearResults reset={reset} />
            ) : (
              pageRows.map((t) => {
                const expanded = selectedId === t.id;
                const canUpdate = properties.some((p) => p.id === t.listing?.id);
                const resolved = t.status === 'resolved';
                const active = t.status === 'in_progress';
                return (
                  <article className={ops.row} key={t.id}>
                    <div>
                      <h3>{t.title}</h3>
                      <p>
                        {t.listing?.title || 'Unlinked request'} ·{' '}
                        {CATEGORY_LABEL[t.category] || t.category} · {formatDate(t.createdAt)}
                      </p>
                    </div>
                    <OpsBadge tone={PRIORITY_META[t.priority].tone}>
                      {PRIORITY_META[t.priority].label}
                    </OpsBadge>
                    <OpsBadge tone={STATUS_META[t.status].tone}>
                      {STATUS_META[t.status].label}
                    </OpsBadge>
                    <button
                      className={ops.link}
                      aria-expanded={expanded}
                      aria-label={'Details for ' + t.title}
                      onClick={() => setSelectedId(expanded ? null : t.id)}
                    >
                      {copyText('common.details')}
                      <ChevronDown className={expanded ? 'rotate-180' : ''} />
                    </button>
                    {expanded && (
                      <div className="basis-full space-y-3 rounded-xl bg-[var(--canvas)] p-4">
                        <strong>
                          {t.reference || t.id} · {t.listing?.address || 'No address'}
                        </strong>
                        <p className="whitespace-pre-line">
                          {t.description || 'No description provided.'}
                        </p>
                        <p>
                          {copyText('operations.reportedBy')} {t.raisedBy?.fullName || copyText('common.unknown')} ·{' '}
                          {t.raisedBy?.phone || t.raisedBy?.email || 'No contact details'}
                        </p>
                        <p>
                          {t.assignedTo ? 'Assigned to ' + t.assignedTo.fullName : copyText('common.unassigned')} ·{' '}
                          {t.resolvedAt
                            ? 'Resolved ' + formatDate(t.resolvedAt)
                            : t.resolutionDueAt
                              ? 'Due ' + formatDate(t.resolutionDueAt)
                              : 'No deadline'}{' '}
                          · Updated {formatDate(t.updatedAt)}
                        </p>
                        <div className="flex flex-wrap items-end gap-3">
                          {canUpdate && !showNewTicket && t.status !== 'closed' && (
                            <form
                              className="flex max-w-full flex-wrap items-end gap-3"
                              onSubmit={(event) => {
                                event.preventDefault();
                                const reason = String(
                                  new FormData(event.currentTarget).get('reason') || ''
                                ).trim();
                                void save('/' + t.id + '/status', {
                                  status: active ? 'resolved' : 'in_progress',
                                  ...(resolved ? { reason } : {}),
                                });
                              }}
                            >
                              {resolved && (
                                <label>
                                  Reason for reopening
                                  <input
                                    className={ops.field}
                                    required
                                    name="reason"
                                    minLength={5}
                                    maxLength={2000}
                                  />
                                </label>
                              )}
                              <button className={ops.primary} disabled={busy}>
                                {busy
                                  ? copyText('common.saving')
                                  : active
                                    ? 'Mark resolved'
                                    : resolved
                                      ? copyText('support.reopenRequest')
                                      : 'Start work'}
                              </button>
                            </form>
                          )}
                          <Link className={ops.secondary} href="/dashboard/agent/messages">
                            {copyText('navigation.openMessages')}
                          </Link>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
            <Pagination page={safePage} pages={pageCount} change={setPage} />
          </>
        )}
      </section>
    </div>
  );
}
