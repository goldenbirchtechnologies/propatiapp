'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { EmptyRecords, Metric, RecordSearch, WorkspaceHeading } from '../EstateWorkspace';
import Link from 'next/link';
import { FileText, Download, Plus, Eye, UserCheck, Clock, FileEdit } from 'lucide-react';
import { useActiveOrganization } from '@/contexts/ActiveOrganizationContext';

// ─── Real AgreementStatus enum from prisma/schema.prisma ───
type AgreementStatus =
  | 'draft'
  | 'pending_landlord'
  | 'pending_tenant'
  | 'tenant_signed'
  | 'landlord_signed'
  | 'fully_signed'
  | 'terminated'
  | 'expired';

interface Agreement {
  id: string;
  type: string;
  status: AgreementStatus;
  rentAmount: number | null;
  rentPeriod: string | null;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  listing: { id: string; title: string; area: string | null } | null;
  tenant: { id: string; fullName: string | null } | null;
  landlord: { id: string; fullName: string | null } | null;
}

const FILTERS: Array<{ key: AgreementStatus | 'all'; label: string }> = [
  { key: 'all', label: 'All statuses' },
  { key: 'draft', label: 'Draft' },
  { key: 'pending_landlord', label: 'Pending Landlord' },
  { key: 'pending_tenant', label: 'Pending Tenant' },
  { key: 'tenant_signed', label: 'Tenant signed' },
  { key: 'landlord_signed', label: 'Landlord signed' },
  { key: 'fully_signed', label: 'Fully Signed' },
  { key: 'terminated', label: 'Terminated' },
  { key: 'expired', label: 'Expired' },
];

const STATUS_META: Record<AgreementStatus, { label: string; cls: string; dot: string }> = {
  draft: {
    label: 'Draft',
    cls: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700',
    dot: 'bg-zinc-400',
  },
  pending_landlord: {
    label: 'Pending Landlord',
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30',
    dot: 'bg-amber-500',
  },
  pending_tenant: {
    label: 'Pending Tenant',
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30',
    dot: 'bg-amber-500',
  },
  tenant_signed: {
    label: 'Tenant Signed',
    cls: 'ew-positive',
    dot: 'bg-primary',
  },
  landlord_signed: {
    label: 'Landlord Signed',
    cls: 'ew-positive',
    dot: 'bg-primary',
  },
  fully_signed: {
    label: 'Fully Signed',
    cls: 'ew-positive',
    dot: 'bg-primary',
  },
  terminated: {
    label: 'Terminated',
    cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/30',
    dot: 'bg-rose-500',
  },
  expired: {
    label: 'Expired',
    cls: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700',
    dot: 'bg-zinc-400',
  },
};

const TYPE_LABELS: Record<string, string> = {
  tenancy: 'Residential Tenancy Deed',
  commercial: 'Commercial Lease',
  short_let: 'Short-let Agreement',
  sale: 'Sale Agreement',
  renewal: 'Lease Renewal',
};

// ─── Style primitives ───
const MUTED = 'text-xs text-zinc-500 dark:text-zinc-400';
const TH = 'px-4 py-3 text-left text-[11px] font-semibold text-zinc-500 dark:text-zinc-400';

function ngn(amount: number | null): string {
  if (amount === null) return '—';
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });
}

function termMonths(start: string | null, end: string | null): string | null {
  if (!start || !end) return null;
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  const months = Math.round((e.getTime() - s.getTime()) / (30.44 * 86400000));
  return months > 0 ? `${months} Months` : null;
}

function initialsOf(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function EstateManagerAgreementsClient({
  initialAgreements,
}: {
  initialAgreements: Agreement[];
}) {
  const copyText = useTranslations();

  const { organization } = useActiveOrganization();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<AgreementStatus | 'all'>('all');

  // The server page fetches agreements for this estate manager's scope; the
  // client applies text search and status filtering over that set.
  const agreements = useMemo(() => initialAgreements, [initialAgreements]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return agreements.filter((a) => {
      const matchesStatus = filter === 'all' || a.status === filter;
      const matchesQuery =
        !q ||
        [a.id, a.listing?.title, a.listing?.area, a.tenant?.fullName, a.landlord?.fullName, a.type]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      return matchesStatus && matchesQuery;
    });
  }, [agreements, query, filter]);

  // Stats from real records
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: agreements.length };
    for (const a of agreements) c[a.status] = (c[a.status] ?? 0) + 1;
    return c;
  }, [agreements]);

  const fullySigned = counts.fully_signed ?? 0;
  const awaiting =
    (counts.pending_landlord ?? 0) +
    (counts.pending_tenant ?? 0) +
    (counts.tenant_signed ?? 0) +
    (counts.landlord_signed ?? 0);
  const drafts = counts.draft ?? 0;

  const activeFilters = FILTERS.filter((f) => f.key === 'all' || (counts[f.key] ?? 0) > 0);

  const exportCsv = () => {
    const header = [
      'Reference',
      'Type',
      'Property',
      'Tenant',
      'Landlord',
      'Start',
      'End',
      'Rent',
      'Period',
      'Status',
    ];
    const rows = filtered.map((a) => [
      a.id.slice(0, 8).toUpperCase(),
      TYPE_LABELS[a.type] ?? a.type,
      a.listing?.title ?? '',
      a.tenant?.fullName ?? '',
      a.landlord?.fullName ?? '',
      a.startDate ?? '',
      a.endDate ?? '',
      a.rentAmount ?? '',
      a.rentPeriod ?? '',
      a.status,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agreements-${organization?.name ?? 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="em-work">
      <WorkspaceHeading
        title={copyText('navigation.agreements')}
        description="Track tenancy agreements from the first draft to the final signature."
      >
        {agreements.length > 0 && (
          <button className="ew-button" onClick={exportCsv} disabled={!filtered.length}>
            <Download size={16} /> Export CSV
          </button>
        )}
        <Link className="ew-button ew-primary" href="/dashboard/estate-manager/agreements/new">
          <Plus size={18} /> {copyText('workspace.createAgreement')}
        </Link>
      </WorkspaceHeading>
      <dl className="ew-metrics">
        <Metric icon={FileText} label="All agreements" value={counts.all} />
        <Metric icon={FileEdit} label="Drafts" value={drafts} />
        <Metric
          icon={Clock}
          label={copyText('operations.awaitingSignature')}
          value={awaiting}
          tone="warning"
        />
        <Metric icon={UserCheck} label="Fully signed" value={fullySigned} />
      </dl>

      <div className="ew-panel">
        {agreements.length === 0 ? (
          <EmptyRecords
            kind="agreements"
            title="No agreements yet"
            description="Create a draft to record the property, parties and lease terms. You can review it before sending it for signature."
            href="/dashboard/estate-manager/agreements/new"
            action="Create your first agreement"
          />
        ) : (
          <>
            <div className="ew-toolbar">
              <RecordSearch
                label="Search by reference, name or property"
                value={query}
                onChange={setQuery}
              />
              <select
                aria-label="Agreement status"
                value={filter}
                onChange={(event) => setFilter(event.target.value as AgreementStatus | 'all')}
              >
                {activeFilters.map(({ key, label }) => (
                  <option key={key} value={key}>
                    {label} ({counts[key] ?? 0})
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="ew-table w-full text-left">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/40">
                    <th className={TH}>{copyText('common.reference')}</th>
                    <th className={TH}>Agreement &amp; property</th>
                    <th className={TH}>Parties</th>
                    <th className={TH}>Lease term</th>
                    <th className={`${TH} text-right`}>Rent</th>
                    <th className={`${TH} text-center`}>{copyText('common.status')}</th>
                    <th className={`${TH} text-right`}>{copyText('common.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400"
                      >
                        No agreements match these filters.{' '}
                        <button
                          className="ew-link"
                          onClick={() => {
                            setQuery('');
                            setFilter('all');
                          }}
                        >
                          Clear filters
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filtered.map((a) => {
                      const meta = STATUS_META[a.status] ?? STATUS_META.draft;
                      const term = termMonths(a.startDate, a.endDate);
                      const downloadable =
                        a.status === 'fully_signed' ||
                        a.status === 'tenant_signed' ||
                        a.status === 'landlord_signed';
                      return (
                        <tr
                          key={a.id}
                          className="group transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                        >
                          <td
                            data-label={copyText('common.reference')}
                            className="whitespace-nowrap px-4 py-3.5"
                          >
                            <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-primary dark:text-[#4edea3]">
                              <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                              {a.id.slice(0, 8).toUpperCase()}
                            </div>
                          </td>
                          <td data-label="Agreement" className="px-4 py-3.5">
                            <div className="flex min-w-0 flex-col">
                              <span className="text-sm font-semibold text-zinc-900 transition-colors group-hover:text-primary dark:text-white">
                                {TYPE_LABELS[a.type] ?? a.type}
                              </span>
                              <span className={`mt-0.5 truncate ${MUTED}`}>
                                {a.listing?.title ?? 'No listing'}
                              </span>
                            </div>
                          </td>
                          <td data-label="Parties" className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 ew-initials shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                                {initialsOf(a.tenant?.fullName)}
                              </div>
                              <div className="flex min-w-0 flex-col">
                                <span className="truncate text-sm font-medium text-zinc-900 dark:text-white">
                                  {a.tenant?.fullName ?? 'Unassigned tenant'}
                                </span>
                                <span className={`truncate ${MUTED}`}>
                                  L: {a.landlord?.fullName ?? '—'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td data-label="Lease term" className="whitespace-nowrap px-4 py-3.5">
                            <div className="flex flex-col">
                              <span className="text-xs font-medium text-zinc-900 dark:text-white">
                                {formatDate(a.startDate)} — {formatDate(a.endDate)}
                              </span>
                              {term && <span className={MUTED}>{term}</span>}
                            </div>
                          </td>
                          <td data-label="Rent" className="whitespace-nowrap px-4 py-3.5 text-right">
                            <span className="font-mono text-sm font-bold text-zinc-900 dark:text-white">
                              {ngn(a.rentAmount)}
                            </span>
                            {a.rentPeriod && <span className={`block ${MUTED}`}>per {a.rentPeriod}</span>}
                          </td>
                          <td
                            data-label={copyText('common.status')}
                            className="whitespace-nowrap px-4 py-3.5 text-center"
                          >
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${meta.cls}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                              {meta.label}
                            </span>
                          </td>
                          <td
                            data-label={copyText('common.actions')}
                            className="whitespace-nowrap px-4 py-3.5 text-right"
                          >
                            <div className="flex items-center justify-end gap-1">
                              <Link
                                href={`/dashboard/estate-manager/agreements/${a.id}`}
                                title="View agreement report"
                                className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-primary dark:hover:bg-zinc-800"
                              >
                                <Eye className="h-[18px] w-[18px]" />
                              </Link>
                              {downloadable ? (
                                <a
                                  href={`/api/agreements/${a.id}/pdf`}
                                  title="Download counterpart PDF"
                                  className="rounded-lg p-1.5 text-primary transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                >
                                  <Download className="h-[18px] w-[18px]" />
                                </a>
                              ) : (
                                <span
                                  title="Pending execution — download disabled"
                                  className="cursor-not-allowed rounded-lg p-1.5 text-zinc-300 opacity-40 dark:text-zinc-600"
                                >
                                  <Download className="h-[18px] w-[18px]" />
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-4 py-3 text-xs dark:border-zinc-800 dark:bg-zinc-800/30">
              <span className={MUTED}>
                {copyText('common.showing')}{' '}
                <span className="font-semibold text-zinc-900 dark:text-white">{filtered.length}</span> of{' '}
                <span className="font-semibold text-zinc-900 dark:text-white">{agreements.length}</span>{' '}
                agreements
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
