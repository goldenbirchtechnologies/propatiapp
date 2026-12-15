'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BadgeCheck,
  CalendarPlus,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  XCircle,
} from 'lucide-react';
import { OpsBadge, formatDate, formatTime, type OpsTone } from '../_ops-ui';
import {
  AgentPageHeader,
  AgentSummary,
  AgentStatCard,
  Blank,
  ClearResults,
  ToolbarSearch,
  ToolbarSelect,
  ops,
  exportRecords,
} from '../_lib/operations';

export type InspectionRow = {
  id: string;
  reference: string;
  status: 'pending' | 'approved' | 'rejected';
  listingId: string | null;
  listingTitle: string | null;
  listingAddress: string | null;
  listingArea: string | null;
  listingState: string | null;
  listingType: string | null;
  coverImage: string | null;
  scheduledAt: string | null;
  completedAt: string | null;
  reportUrl: string | null;
  notes: string | null;
  currentLayer: number;
  ownerName: string | null;
};

const STATUS_META: Record<InspectionRow['status'], { label: string; tone: OpsTone }> = {
  pending: { label: 'Pending', tone: 'neutral' },
  approved: { label: 'Completed', tone: 'success' },
  rejected: { label: 'Cancelled', tone: 'danger' },
};

const TYPE_LABEL: Record<string, string> = {
  sale: 'Outright Sale',
  rent: 'Residential Lease',
  lease: 'Commercial Lease',
  shortlet: 'Short-Let',
  roomshare: 'Room Share',
};

export default function AgentInspectionsClient({
  initialInspections,
}: {
  initialInspections: InspectionRow[];
}) {
  const copyText = useTranslations();

  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [dateRange, setDateRange] = useState('all');

  const counts = useMemo(() => {
    const by = (pred: (i: InspectionRow) => boolean) => initialInspections.filter(pred).length;
    return {
      total: initialInspections.length,
      pending: by((i) => i.status === 'pending'),
      completed: by((i) => i.status === 'approved'),
      cancelled: by((i) => i.status === 'rejected'),
    };
  }, [initialInspections]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = Date.now();
    return initialInspections.filter((i) => {
      if (filter !== 'all' && i.status !== filter) return false;
      if (dateRange !== 'all') {
        const ts = i.scheduledAt ? new Date(i.scheduledAt).getTime() : null;
        if (ts === null) return false;
        const day = 86400000;
        if (dateRange === 'upcoming') {
          if (i.status !== 'pending' || ts < now || ts > now + 14 * day) return false;
        } else if (ts > now || ts < now - (dateRange === '30d' ? 30 : 90) * day) return false;
      }
      if (!q) return true;
      return [
        i.reference,
        i.listingTitle ?? '',
        i.listingAddress ?? '',
        i.listingArea,
        i.listingState,
        i.id,
        i.ownerName ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [initialInspections, filter, query, dateRange]);

  const latest = initialInspections
    .filter((i) => i.reportUrl)
    .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''))[0];
  const router = useRouter();
  const [editing, setEditing] = useState('');
  const [saving, setSaving] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  async function schedule(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const date = new Date(String(new FormData(event.currentTarget).get('visit')));
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      setError('Choose a future date and time.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const response = await fetch('/api/verification/inspections/' + id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scheduledDate: date.toISOString() }),
      });
      if (!response.ok) throw new Error('Could not update this visit. Please try again.');
      setEditing('');
      startTransition(() => router.refresh());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update this visit.');
    } finally {
      setSaving(false);
    }
  }
  function exportLog() {
    exportRecords('inspections', [
      ['Reference', 'Property', 'Address', 'Scheduled', 'Completed', 'Status'],
      ...filtered.map((i) => [
        i.reference,
        i.listingTitle || '',
        i.listingAddress || '',
        i.scheduledAt || '',
        i.completedAt || '',
        STATUS_META[i.status].label,
      ]),
    ]);
  }
  return (
    <div className={ops.page}>
      <AgentPageHeader
        title={copyText('navigation.inspections')}
        description="Review assigned property checks, visit dates and reports."
        actions={
          <>
            {latest?.reportUrl && (
              <a className={ops.secondary} href={latest.reportUrl} target="_blank" rel="noreferrer">
                <FileText />
                Latest report
              </a>
            )}
            <Link className={ops.primary} href="/dashboard/agent/schedule?new=inspection">
              <CalendarPlus />
              {copyText('common.scheduleInspection')}
            </Link>
          </>
        }
      />
      <AgentSummary label="Inspection summary">
        <AgentStatCard label="All inspections" icon={<ClipboardCheck />} value={counts.total} />
        <AgentStatCard label={copyText('common.pending')} accent="amber" icon={<Clock />} value={counts.pending} />
        <AgentStatCard label={copyText('common.completed')} icon={<BadgeCheck />} value={counts.completed} />
        <AgentStatCard
          label={copyText('common.cancelled')}
          icon={<XCircle />}
          value={counts.cancelled}
          accent={counts.cancelled ? 'red' : 'neutral'}
        />
      </AgentSummary>
      <section className={ops.panel} aria-label="Assigned inspections">
        {!counts.total ? (
          <Blank
            icon={ClipboardCheck}
            title="No assigned inspections"
            action={
              <Link className={ops.link} href="/dashboard/agent/schedule">
                View schedule
              </Link>
            }
          >
            Verification visits appear here when assigned to you. Visits you book yourself appear on
            your schedule.
          </Blank>
        ) : (
          <>
            <div className={ops.tools}>
              <ToolbarSearch
                value={query}
                onChange={setQuery}
                placeholder="Search properties, owners or references"
              />
              <ToolbarSelect
                ariaLabel="Inspection status"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'All statuses' },
                  ...Object.entries(STATUS_META).map(([value, { label }]) => ({ value, label })),
                ]}
              />
              <ToolbarSelect
                ariaLabel="Visit dates"
                value={dateRange}
                onChange={setDateRange}
                options={[
                  { value: 'all', label: 'All dates' },
                  { value: 'upcoming', label: 'Next 14 days' },
                  { value: '30d', label: 'Past 30 days' },
                  { value: '90d', label: 'Past 90 days' },
                ]}
              />
              <button className={ops.secondary} disabled={!filtered.length} onClick={exportLog}>
                <Download />
                {copyText('common.exportCsv')}
              </button>
            </div>
            {!filtered.length ? (
              <ClearResults
                reset={() => {
                  setQuery('');
                  setFilter('all');
                  setDateRange('all');
                }}
              />
            ) : (
              filtered.map((i) => (
                <article key={i.id} className={ops.row}>
                  <div className="flex items-start gap-3">
                    {i.coverImage && (
                      <a href={i.coverImage} target="_blank" rel="noreferrer" className="shrink-0">
                        <img
                          className="h-16 w-16 rounded-xl object-cover"
                          src={i.coverImage}
                          alt={i.listingTitle || 'Property photo'}
                        />
                      </a>
                    )}
                    <div>
                      <h3>{i.listingTitle || 'Unlinked inspection'}</h3>
                      <p>
                        {[i.listingAddress, i.listingArea, i.listingState]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                      <p>
                        {[
                          i.reference,
                          i.listingType && (TYPE_LABEL[i.listingType] || i.listingType),
                          i.ownerName,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>
                  <div>
                    <span className="font-medium">
                      {i.scheduledAt
                        ? formatDate(i.scheduledAt) + ' · ' + formatTime(i.scheduledAt)
                        : 'No visit date'}
                    </span>
                    {i.completedAt && <p>{copyText('common.completed')} {formatDate(i.completedAt)}</p>}
                  </div>
                  <OpsBadge tone={STATUS_META[i.status].tone}>
                    {i.status === 'pending' && i.scheduledAt
                      ? copyText('common.scheduled')
                      : STATUS_META[i.status].label}
                  </OpsBadge>
                  {i.reportUrl && (
                    <a
                      className={ops.secondary}
                      href={i.reportUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <FileText />
                      Open report
                    </a>
                  )}
                  {i.status === 'pending' && editing !== i.id && (
                    <button
                      className={ops.secondary}
                      disabled={pending || saving}
                      onClick={() => {
                        setEditing(i.id);
                        setError('');
                      }}
                    >
                      {i.scheduledAt ? copyText('discovery.reschedule') : 'Set date'}
                    </button>
                  )}
                  {i.notes && <p className="basis-full">{i.notes}</p>}
                  {editing === i.id && (
                    <form
                      className="flex min-w-0 basis-full flex-wrap items-end gap-3"
                      onSubmit={(event) => schedule(event, i.id)}
                    >
                      <label className="min-w-0">
                        Visit date and time
                        <input className={ops.field} type="datetime-local" required name="visit" />
                      </label>
                      <button className={ops.primary} disabled={saving}>
                        {saving ? copyText('common.saving') : 'Save date'}
                      </button>
                      <button
                        className={ops.secondary}
                        type="button"
                        disabled={saving}
                        onClick={() => setEditing('')}
                      >
                        {copyText('common.cancel')}
                      </button>
                      {error && (
                        <p role="alert" className="basis-full">
                          {error}
                        </p>
                      )}
                    </form>
                  )}
                </article>
              ))
            )}
          </>
        )}
      </section>
    </div>
  );
}
