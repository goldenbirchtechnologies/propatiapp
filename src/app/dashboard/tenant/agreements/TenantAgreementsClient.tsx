'use client';

import { SigningInvitations } from '@/components/agreements/SigningInvitations';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDownToLine,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock3,
  FileText,
  Info,
  MapPin,
  Search,
  Signature,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatDateLong, formatNairaFull } from '@/lib/utils';

type AgreementFilter = 'all' | 'signature' | 'signed' | 'active' | 'expiring' | 'past';

type AgreementRow = {
  id: string;
  type: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  rentAmount: number;
  cautionDeposit: number;
  serviceCharge: number;
  rentPeriod: string | null;
  createdAt: string;
  landlordSignedAt: string | null;
  tenantSignedAt: string | null;
  pdfUrl: string | null;
  listing: {
    id: string;
    title: string;
    address: string;
    area: string | null;
    state: string | null;
    images: { url: string; isCover: boolean }[];
  } | null;
  landlord: { id: string; fullName: string | null; email: string | null; avatarUrl?: string | null } | null;
  agent: { id: string; fullName: string | null } | null;
  signatures: { id: string; role: string; signedAt: string }[];
  rentSchedule: { id: string; dueDate: string; amount: number; status: string }[];
  stampDuty: { amount: number; status: string; certificateNumber: string | null } | null;
};

const EXECUTION_META: Record<string, { label: string; tone: string }> = {
  draft: { label: 'Draft', tone: 'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300' },
  pending_landlord: { label: 'Awaiting landlord signature', tone: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200' },
  pending_tenant: { label: 'Awaiting your signature', tone: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200' },
  tenant_signed: { label: 'Tenant signed', tone: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200' },
  landlord_signed: { label: 'Landlord signed', tone: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200' },
  fully_signed: { label: 'Fully signed', tone: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200' },
  terminated: { label: 'Terminated', tone: 'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300' },
  expired: { label: 'Expired', tone: 'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300' },
};

function agreementReference(id: string) {
  return 'AGR-' + id.slice(-8).toUpperCase();
}

function daysUntil(endDate: string | null) {
  if (!endDate) return null;
  const date = new Date(endDate);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / 86400000);
}

function executionStatus(agreement: AgreementRow) {
  return EXECUTION_META[agreement.status] ?? {
    label: agreement.status.replace(/_/g, ' '),
    tone: 'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300',
  };
}

function tenancyStatus(agreement: AgreementRow) {
  if (agreement.status === 'terminated') return 'Terminated';
  if (agreement.status === 'expired') return 'Expired';
  if (agreement.status !== 'fully_signed') return 'Not active';
  if (!agreement.startDate || !agreement.endDate) return 'Dates not set';
  const start = new Date(agreement.startDate);
  const end = new Date(agreement.endDate);
  const now = new Date();
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 'Dates not set';
  if (start > now) return 'Upcoming';
  if (end < now) return 'Expired';
  const remainingDays = daysUntil(agreement.endDate);
  return remainingDays !== null && remainingDays <= 90 ? 'Expiring soon' : 'Active';
}

function awaitingTenantSignature(agreement: AgreementRow) {
  return ['pending_tenant', 'landlord_signed'].includes(agreement.status) &&
    !agreement.signatures.some((signature) => signature.role === 'tenant');
}

function tenancyTone(status: string) {
  if (status === 'Active') return 'text-emerald-800 dark:text-emerald-300';
  if (status === 'Expiring soon') return 'text-amber-800 dark:text-amber-200';
  if (status === 'Upcoming') return 'text-blue-800 dark:text-blue-200';
  return 'text-zinc-600 dark:text-zinc-400';
}

function formatDate(value: string | null) {
  return value ? formatDateLong(value) : 'Not set';
}

function matchesDateRange(value: string | null, from: string, to: string) {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  if (from && date < new Date(from + 'T00:00:00')) return false;
  if (to && date > new Date(to + 'T23:59:59.999')) return false;
  return true;
}

function csvCell(value: string | number) {
  return '"' + String(value).replace(/"/g, '""') + '"';
}

function StatusPill({ status }: { status: string }) {
  const meta = EXECUTION_META[status] ?? {
    label: status.replace(/_/g, ' '),
    tone: 'border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300',
  };
  return (
    <span className={'inline-flex max-w-full items-center rounded-full border px-2.5 py-1 text-xs font-medium ' + meta.tone}>
      {meta.label}
    </span>
  );
}

function Metric({
  title,
  count,
  caption,
  selected,
  onClick,
  icon: Icon,
}: {
  title: string;
  count: number;
  caption: string;
  selected: boolean;
  onClick: () => void;
  icon: typeof FileText;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={
        'min-w-0 rounded-xl border bg-white p-4 text-left transition-colors hover:border-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:bg-zinc-900 ' +
        (selected
          ? 'border-emerald-500 ring-1 ring-emerald-500/20 dark:border-emerald-400'
          : 'border-zinc-200 dark:border-white/[0.08]')
      }
    >
      <span className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-zinc-600 dark:text-zinc-300">{title}</span>
        <Icon className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
      </span>
      <span className="mt-3 block text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">{count}</span>
      <span className="mt-1 hidden text-xs leading-5 text-zinc-600 sm:block dark:text-zinc-400">{caption}</span>
    </button>
  );
}

export default function TenantAgreementsClient({
  agreements,
  loadError,
}: {
  agreements: AgreementRow[];
  loadError?: string | null;
}) {
  const copyText = useTranslations();

  const [filter, setFilter] = useState<AgreementFilter>('all');
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [uploadInfoOpen, setUploadInfoOpen] = useState(false);
  const router = useRouter();

  const counts = useMemo(() => {
    const awaitingSignature = agreements.filter(awaitingTenantSignature).length;
    const fullySigned = agreements.filter((item) => item.status === 'fully_signed').length;
    const active = agreements.filter((item) => item.status === 'fully_signed' && ['Active', 'Expiring soon'].includes(tenancyStatus(item))).length;
    const expiring = agreements.filter((item) => item.status === 'fully_signed' && tenancyStatus(item) === 'Expiring soon').length;
    const past = agreements.filter((item) => item.status === 'expired' || item.status === 'terminated' || tenancyStatus(item) === 'Expired').length;
    return { total: agreements.length, awaitingSignature, fullySigned, active, expiring, past };
  }, [agreements]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return agreements.filter((item) => {
      const tenancy = tenancyStatus(item);
      const isPast = item.status === 'expired' || item.status === 'terminated' || tenancy === 'Expired';
      const needsSignature = awaitingTenantSignature(item);
      const matchesFilter =
        filter === 'all' ||
        (filter === 'signature' && needsSignature) ||
        (filter === 'signed' && item.status === 'fully_signed') ||
        (filter === 'active' && item.status === 'fully_signed' && ['Active', 'Expiring soon'].includes(tenancy)) ||
        (filter === 'expiring' && item.status === 'fully_signed' && tenancy === 'Expiring soon') ||
        (filter === 'past' && isPast);
      if (!matchesFilter) return false;
      if ((fromDate || toDate) && !matchesDateRange(item.startDate, fromDate, toDate)) return false;
      if (!term) return true;
      const haystack = [
        item.listing?.title ?? '',
        item.listing?.address ?? '',
        item.listing?.area ?? '',
        item.listing?.state ?? '',
        item.landlord?.fullName ?? '',
        item.landlord?.email ?? '',
        item.id,
        agreementReference(item.id),
        item.type,
        executionStatus(item).label,
        tenancy,
      ].join(' ').toLowerCase();
      return haystack.includes(term);
    });
  }, [agreements, filter, query, fromDate, toDate]);

  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const rangeStart = filtered.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, filtered.length);

  function setActiveFilter(next: AgreementFilter) {
    setFilter(next);
    setPage(1);
  }

  function exportCsv() {
    const rows = filtered.map((item) => [
      agreementReference(item.id),
      item.listing?.title ?? '',
      item.landlord?.fullName ?? '',
      item.type,
      item.startDate ?? '',
      item.endDate ?? '',
      item.rentAmount,
      executionStatus(item).label,
      tenancyStatus(item),
    ].map(csvCell).join(','));
    const csv = [
      ['Reference', 'Property', 'Landlord', 'Agreement type', 'Start date', 'End date', 'Rent', 'Signing status', 'Tenancy status'].map(csvCell).join(','),
      ...rows,
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'propatibox-agreements.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function openUploadInfo() {
    setUploadInfoOpen(true);
  }

  return (
    <main className="mx-auto w-full max-w-[1400px] space-y-6 pb-8">
      <SigningInvitations/>


      <header className="flex flex-col gap-4 border-b border-zinc-200 pb-5 dark:border-white/[0.08] sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-white">{copyText('navigation.agreements')}</h1>
          <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">Review tenancy dates, documents and signatures.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={openUploadInfo}>
            <FileText className="mr-2 h-4 w-4" /> How to add an agreement
          </Button>
          {agreements.length > 0 && <Button asChild size="sm" className="bg-primary text-white hover:bg-primary/90">
            <Link href="/dashboard/tenant/search"><Building2 className="mr-2 h-4 w-4" /> {copyText('workspace.viewProperties')}</Link>
          </Button>}
        </div>
      </header>

      {loadError ? (
        <section className="rounded-xl border border-red-200 bg-red-50 p-5 dark:border-red-500/20 dark:bg-red-500/[0.08]" role="alert">
          <h2 className="font-semibold text-zinc-900 dark:text-white">Agreements couldn’t be loaded</h2>
          <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">{loadError}</p>
          <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => router.refresh()}>{copyText('common.tryAgain')}</Button>
        </section>
      ) : (
        <>
          {agreements.length > 0 && (
            <section className="grid grid-cols-3 gap-3" aria-label="Agreement overview">
              <Metric title={copyText('operations.awaitingSignature')} count={counts.awaitingSignature} caption="Tenant signature is not recorded" selected={filter === 'signature'} onClick={() => setActiveFilter(filter === 'signature' ? 'all' : 'signature')} icon={Signature} />
              <Metric title="Active tenancies" count={counts.active} caption="Fully signed agreements within their tenancy dates" selected={filter === 'active'} onClick={() => setActiveFilter(filter === 'active' ? 'all' : 'active')} icon={CheckCircle2} />
              <Metric title="Past agreements" count={counts.past} caption="Expired or terminated agreement records" selected={filter === 'past'} onClick={() => setActiveFilter(filter === 'past' ? 'all' : 'past')} icon={Clock3} />
            </section>
          )}

          <section className="space-y-4" aria-label={copyText('navigation.agreements')}>
            {agreements.length > 0 && (
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900">
                <div className="flex flex-col gap-3">
                  <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap" role="group" aria-label="Filter agreements">
                    {([
                      ['all', 'All', counts.total],
                      ['signature', 'Needs your signature', counts.awaitingSignature],
                      ['signed', 'Fully signed', counts.fullySigned],
                      ['active', 'Active tenancies', counts.active],
                      ['expiring', 'Expiring soon', counts.expiring],
                      ['past', 'Past', counts.past],
                    ] as [AgreementFilter, string, number][]).map(([key, label, count]) => (
                      <button
                        type="button"
                        key={key}
                        onClick={() => setActiveFilter(key)}
                        aria-pressed={filter === key}
                        className={'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ' +
                          (filter === key
                            ? 'bg-emerald-700 text-white dark:bg-emerald-500 dark:text-zinc-950'
                            : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-white/[0.06] dark:text-zinc-300 dark:hover:bg-white/[0.1]')}
                      >
                        {label}<span className={filter === key ? 'text-white/80 dark:text-zinc-950/70' : 'text-zinc-500'}>{count}</span>
                      </button>
                    ))}
                  </div>
                  <div className="grid items-end gap-3 md:grid-cols-[minmax(190px,1fr)_160px_160px_auto]">
                    <label className="relative block">
                      <span className="sr-only">{copyText('operations.searchAgreements')}</span>
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden="true" />
                      <Input
                        value={query}
                        onChange={(event) => { setQuery(event.target.value); setPage(1); }}
                        placeholder="Property, landlord or reference"
                        className="h-10 pl-9"
                      />
                    </label>
                    <label className="grid gap-1 text-xs text-muted-foreground">Tenancy starts from
                      <Input type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(1); }} className="h-10" aria-label="Tenancy starts from" />
                    </label>
                    <label className="grid gap-1 text-xs text-muted-foreground">Tenancy starts through
                      <Input type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(1); }} className="h-10" aria-label="Tenancy starts through" />
                    </label>
                    <Button type="button" variant="outline" className="h-10" onClick={exportCsv} disabled={filtered.length === 0}>
                      <ArrowDownToLine className="mr-2 h-4 w-4" /> {copyText('common.export')}
                    </Button>
                  </div>
                </div>
              </div>
            )}
            {filtered.length === 0 ? (
              agreements.length === 0 ? (
                <section className="rounded-xl border border-zinc-200 bg-white px-5 py-12 text-center dark:border-white/[0.08] dark:bg-zinc-900">
                  <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-700 dark:bg-white/[0.08] dark:text-zinc-300">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h2 className="mt-4 text-lg font-semibold text-zinc-950 dark:text-white">{copyText('operations.noAgreementsYet')}</h2>
                  <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                    When your landlord shares an agreement, you can review the terms and check signing progress here.
                  </p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <Button asChild className="bg-primary text-white hover:bg-primary/90">
                      <Link href="/dashboard/tenant/search">{copyText('discovery.browseProperties')} <ArrowRight className="ml-2 h-4 w-4" /></Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link href="/agreements">Learn about agreements</Link>
                    </Button>
                  </div>
                </section>
              ) : (
                <section className="rounded-xl border border-dashed border-zinc-300 px-5 py-10 text-center dark:border-white/15">
                  <Search className="mx-auto h-5 w-5 text-zinc-500" aria-hidden="true" />
                  <h2 className="mt-3 font-semibold text-zinc-900 dark:text-white">No agreements match these filters</h2>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Adjust your search or tenancy start date range to see more records.</p>
                  <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => { setQuery(''); setFromDate(''); setToDate(''); setActiveFilter('all'); }}>{copyText('common.clearFilters')}</Button>
                </section>
              )
            ) : (
              <>
                <div className="hidden overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-zinc-900 xl:block">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1200px] text-left text-sm">
                      <thead className="bg-zinc-50 text-xs font-medium text-zinc-600 dark:bg-white/[0.04] dark:text-zinc-400">
                        <tr>
                          <th className="px-4 py-3">{copyText('common.reference')}</th>
                          <th className="px-4 py-3">{copyText('common.property')}</th>
                          <th className="px-4 py-3">{copyText('navigation.landlord')}</th>
                          <th className="px-4 py-3">Tenancy period</th>
                          <th className="px-4 py-3 text-right">{copyText('navigation.rent')}</th>
                          <th className="px-4 py-3">{copyText('operations.signingStatus')}</th>
                          <th className="px-4 py-3">{copyText('workflow.tenancy')}</th>
                          <th className="px-4 py-3 text-right">{copyText('common.actions')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-white/[0.06]">
                        {visible.map((item) => {
                          const image = item.listing?.images[0]?.url;
                          const tenancy = tenancyStatus(item);
                          const canSign = (item.status === 'pending_tenant' || item.status === 'landlord_signed') &&
                            !item.signatures.some((signature) => signature.role === 'tenant');
                          return (
                            <tr key={item.id} className="transition-colors hover:bg-zinc-50/80 dark:hover:bg-white/[0.025]">
                              <td className="whitespace-nowrap px-4 py-4">
                                <Link href={'/dashboard/tenant/agreements/' + item.id} className="font-mono text-xs font-medium text-emerald-800 hover:underline dark:text-emerald-300">{agreementReference(item.id)}</Link>
                                <p className="mt-1 text-xs capitalize text-zinc-500">{item.type.replace(/_/g, ' ')}</p>
                              </td>
                              <td className="px-4 py-4">
                                <div className="flex min-w-[230px] items-center gap-3">
                                  <div className="h-12 w-16 shrink-0 overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800">
                                    {image ? <img src={image} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center"><Building2 className="h-5 w-5 text-zinc-400" /></span>}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-zinc-950 dark:text-white">{item.listing?.title || 'Property not linked'}</p>
                                    <p className="mt-1 flex items-center gap-1 truncate text-xs text-zinc-600 dark:text-zinc-400"><MapPin className="h-3 w-3 shrink-0" />{item.listing?.area || item.listing?.address || 'Location not set'}{item.listing?.state ? ', ' + item.listing.state : ''}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-4">
                                <p className="max-w-[165px] truncate font-medium text-zinc-800 dark:text-zinc-200">{item.landlord?.fullName || copyText('common.notProvided')}</p>
                                {item.landlord?.email && <a href={'mailto:' + item.landlord.email} className="mt-1 block max-w-[165px] truncate text-xs text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400">{item.landlord.email}</a>}
                              </td>
                              <td className="whitespace-nowrap px-4 py-4">
                                <p className="text-zinc-800 dark:text-zinc-200">{formatDate(item.startDate)} – {formatDate(item.endDate)}</p>
                                <p className="mt-1 text-xs capitalize text-zinc-500">{item.type.replace(/_/g, ' ')}</p>
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-right">
                                <p className="font-medium text-zinc-950 dark:text-white">{formatNairaFull(item.rentAmount)}</p>
                                <p className="mt-1 text-xs text-zinc-500">{item.rentPeriod ? `per ${item.rentPeriod}` : 'Frequency not set'}</p>
                              </td>
                              <td className="px-4 py-4"><StatusPill status={item.status} /></td>
                              <td className="px-4 py-4">
                                <span className={'text-sm font-medium ' + tenancyTone(tenancy)}>{tenancy}</span>
                                {item.stampDuty && <p className="mt-1 text-xs text-zinc-500">Stamp duty: {item.stampDuty.status.replace(/_/g, ' ')}</p>}
                                {tenancy === 'Expiring soon' && <p className="mt-1 text-xs text-zinc-500">{daysUntil(item.endDate)} days remaining</p>}
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-right">
                                <div className="flex justify-end gap-2">
                                  <Button asChild variant="outline" size="sm">
                                    <Link href={'/dashboard/tenant/agreements/' + item.id}>{copyText('common.view')}</Link>
                                  </Button>
                                  {canSign && <Button asChild size="sm" className="bg-primary text-white hover:bg-primary/90"><Link href={'/dashboard/tenant/agreements/' + item.id + '/sign'}>Review and sign</Link></Button>}
                                  {item.pdfUrl && <Button asChild variant="ghost" size="sm"><a href={item.pdfUrl} target="_blank" rel="noopener noreferrer">PDF</a></Button>}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="grid gap-3 xl:hidden">
                  {visible.map((item) => {
                    const image = item.listing?.images[0]?.url;
                    const tenancy = tenancyStatus(item);
                    const canSign = (item.status === 'pending_tenant' || item.status === 'landlord_signed') &&
                      !item.signatures.some((signature) => signature.role === 'tenant');
                    return (
                      <article key={item.id} className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/[0.08] dark:bg-zinc-900">
                        <div className="flex gap-3">
                          <div className="h-[68px] w-[84px] shrink-0 overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-800">
                            {image ? <img src={image} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center"><Building2 className="h-5 w-5 text-zinc-400" /></span>}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-zinc-950 dark:text-white">{item.listing?.title || 'Property not linked'}</p>
                            <p className="mt-1 flex items-center gap-1 truncate text-xs text-zinc-600 dark:text-zinc-400"><MapPin className="h-3 w-3 shrink-0" />{item.listing?.area || item.listing?.address || 'Location not set'}{item.listing?.state ? ', ' + item.listing.state : ''}</p>
                            <p className="mt-2 font-mono text-xs text-zinc-600 dark:text-zinc-400">{agreementReference(item.id)}</p>
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2">
                          <StatusPill status={item.status} />
                          <span className={'inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium dark:bg-white/[0.06] ' + tenancyTone(tenancy)}>{tenancy}</span>
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-zinc-100 pt-3 text-sm dark:border-white/[0.06]">
                          <div><p className="text-xs text-zinc-500">{copyText('navigation.landlord')}</p><p className="mt-1 truncate text-zinc-800 dark:text-zinc-200">{item.landlord?.fullName || copyText('common.notProvided')}</p></div>
                          <div><p className="text-xs text-zinc-500">{copyText('operations.agreementType')}</p><p className="mt-1 capitalize text-zinc-800 dark:text-zinc-200">{item.type.replace(/_/g, ' ')}</p></div>
                          <div><p className="text-xs text-zinc-500">Tenancy period</p><p className="mt-1 text-zinc-800 dark:text-zinc-200">{formatDate(item.startDate)} – {formatDate(item.endDate)}</p></div>
                          <div><p className="text-xs text-zinc-500">{copyText('navigation.rent')}</p><p className="mt-1 font-medium text-zinc-900 dark:text-white">{formatNairaFull(item.rentAmount)}</p></div>
                        </div>
                        {item.stampDuty && <p className="mt-3 text-xs text-zinc-600 dark:text-zinc-400">Stamp duty record: {item.stampDuty.status.replace(/_/g, ' ')}</p>}
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Button asChild size="sm" className="bg-primary text-white hover:bg-primary/90">
                            <Link href={'/dashboard/tenant/agreements/' + item.id}>{copyText('dashboard.viewAgreement')} <ArrowRight className="ml-2 h-4 w-4" /></Link>
                          </Button>
                          {canSign && <Button asChild variant="outline" size="sm"><Link href={'/dashboard/tenant/agreements/' + item.id + '/sign'}>Review and sign</Link></Button>}
                          {item.pdfUrl && <Button asChild variant="outline" size="sm"><a href={item.pdfUrl} target="_blank" rel="noopener noreferrer">Open PDF</a></Button>}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            {filtered.length > 0 && (
              <div className="flex flex-col gap-3 text-sm text-zinc-600 dark:text-zinc-400 sm:flex-row sm:items-center sm:justify-between">
                <p>{copyText('common.showing')} {rangeStart}–{rangeEnd} of {filtered.length} matching agreements</p>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>{copyText('common.previous')}</Button>
                  <span aria-live="polite" className="min-w-16 text-center text-xs">{copyText('common.page')} {page} of {pageCount}</span>
                  <Button type="button" variant="outline" size="sm" disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>{copyText('common.next')}</Button>
                </div>
              </div>
            )}
          </section>

          {agreements.length > 0 && <section className="flex gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-white/[0.08] dark:bg-white/[0.03]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
            <p className="text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              Signing status comes from recorded signatures. Tenancy status is based on the agreement state and its dates. Stamp duty appears only when a linked stamp duty record is available.
            </p>
          </section>}
        </>
      )}

      <Dialog open={uploadInfoOpen} onOpenChange={setUploadInfoOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload an existing agreement</DialogTitle>
            <DialogDescription>
              Ask your landlord or their agent to upload the agreement and link it to your tenancy.
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-lg bg-zinc-50 p-3 text-sm leading-6 text-zinc-700 dark:bg-white/[0.04] dark:text-zinc-300">
            A file upload by itself does not mark an agreement as signed or a tenancy as active. The record will show its signing and tenancy status separately.
          </p>
          <DialogFooter>
            <Button type="button" onClick={() => setUploadInfoOpen(false)}>Understood</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
