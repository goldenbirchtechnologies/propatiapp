'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ArrowDownToLine, ArrowRight, ChevronLeft, ChevronRight, FileText, MoreHorizontal, Plus, Search, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { actionClass, date, Detail, humanize, inputClass, money, mutedClass, panelClass, StateBadge } from './shared';
import type { TenancyRecord, TenancyResponse, UnitDetail } from './types';

export function TenantHistory({ unit, orgId }: { unit: UnitDetail; orgId: string }) {
  const copyText = useTranslations();

  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [selected, setSelected] = useState<{ record: TenancyRecord; view: 'tenant' | 'tenancy' | 'agreement' | 'payments' | 'moves' } | null>(null);
  useEffect(() => { const timer = setTimeout(() => { setQuery(search); setPage(1); }, 250); return () => clearTimeout(timer); }, [search]);
  const params = new URLSearchParams({ page: String(page), search: query, status, ...(from ? { from } : {}), ...(to ? { to } : {}) });
  const invalidPeriod = !!from && !!to && from > to;
  const endpoint = `/api/orgs/${orgId}/units/${unit.id}/tenancies`;
  const { data, isLoading, error, refetch, isFetching } = useQuery<TenancyResponse>({
    queryKey: ['unit-tenancies', orgId, unit.id, page, query, status, from, to],
    queryFn: async () => { const response = await fetch(`${endpoint}?${params}`); const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not load tenant history.'); return result; },
    enabled: !invalidPeriod,
  });
  const hasFilters = !!search || status !== 'all' || !!from || !!to;
  const canCreate = unit.canManage && !!data && !data.hasOpenAgreement && !unit.currentTenantId && unit.occupancy === 'VACANT' && unit.status === 'AVAILABLE' && ['vacant', 'available'].includes(unit.occupancyState);
  const creationHref = `/dashboard/estate-manager/applications?unitId=${encodeURIComponent(unit.id)}&orgId=${encodeURIComponent(orgId)}`;
  function clearFilters() { setSearch(''); setQuery(''); setStatus('all'); setFrom(''); setTo(''); setPage(1); }

  async function exportCsv() {
    setExporting(true); setExportError('');
    try {
      const response = await fetch(`${endpoint}?${params}&export=csv`);
      if (!response.ok) { const result = await response.json(); throw new Error(result.error || 'Could not export records.'); }
      const url = URL.createObjectURL(await response.blob()); const link = document.createElement('a'); link.href = url; link.download = `unit-${unit.unitNumber}-tenant-history.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) { setExportError(reason instanceof Error ? reason.message : 'Could not export records.'); }
    finally { setExporting(false); }
  }

  return <section className={panelClass} aria-labelledby="tenant-history-heading">
    <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-6">
      <div><h2 id="tenant-history-heading" className="text-base font-semibold">Tenant History</h2><p className={`mt-1 text-sm ${mutedClass}`}>Tenants, lease periods and agreements for this unit.</p></div>
      <div className="flex gap-2">{unit.canManage && <Button size="sm" variant="outline" disabled={exporting || !data?.pagination.total || !!error || invalidPeriod} onClick={() => void exportCsv()}><ArrowDownToLine className="mr-2 h-4 w-4" />{exporting ? 'Exporting…' : copyText('common.exportCsv')}</Button>}{canCreate && !!data?.pagination.allCount && <Button size="sm" className={actionClass} asChild><Link href={creationHref}><Plus className="mr-2 h-4 w-4" />Create Tenancy</Link></Button>}</div>
    </div>
    <div className="grid items-end gap-3 border-y border-zinc-200 bg-zinc-50/70 px-4 py-4 sm:grid-cols-2 sm:px-6 xl:grid-cols-[minmax(200px,1fr)_150px_155px_155px] dark:border-zinc-800 dark:bg-zinc-900/40">
      <label className="block"><span className={`mb-1.5 block text-xs font-medium ${mutedClass}`}>Search tenants</span><span className="relative block"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-zinc-500" /><input className={`${inputClass} pl-9`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={unit.canManage ? 'Name, email or phone' : copyText('operations.tenantName')} type="search" /></span></label>
      <label><span className={`mb-1.5 block text-xs font-medium ${mutedClass}`}>{copyText('workflow.tenancy')}</span><select className={inputClass} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>{['all', 'active', 'upcoming', 'pending', 'ended'].map((value) => <option value={value} key={value}>{value === 'all' ? copyText('common.allStatuses') : humanize(value)}</option>)}</select></label>
      <label><span className={`mb-1.5 block text-xs font-medium ${mutedClass}`}>Period from</span><input className={inputClass} type="date" value={from} max={to || undefined} onChange={(event) => { setFrom(event.target.value); setPage(1); }} /></label>
      <label><span className={`mb-1.5 block text-xs font-medium ${mutedClass}`}>Period to</span><input className={inputClass} type="date" value={to} min={from || undefined} onChange={(event) => { setTo(event.target.value); setPage(1); }} /></label>
    </div>
    {invalidPeriod && <p role="alert" className="px-6 py-3 text-sm text-red-700 dark:text-red-300">Choose an end date on or after the start date.</p>}
    {exportError && <p role="alert" className="px-6 py-3 text-sm text-red-700 dark:text-red-300">{exportError}</p>}
    {isLoading ? <div className="space-y-3 p-6" aria-label="Loading tenant history" aria-busy="true">{[1, 2, 3].map((item) => <Skeleton key={item} className="h-14 w-full rounded-[8px]" />)}</div> : error ? <div role="alert" className="p-6"><p className="text-sm text-red-700 dark:text-red-300">{error.message}</p><Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>Retry tenant history</Button></div> : !invalidPeriod && data?.data.length ? <>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tenant history table"><table className="w-full min-w-[1000px] text-left text-sm">
        <caption className="sr-only">Tenant history for Unit {unit.unitNumber}. Amounts in Nigerian naira.</caption>
        <thead className={`border-b border-zinc-200 text-xs ${mutedClass} dark:border-zinc-800`}><tr>{['Tenant', 'Rent', 'Security deposit', 'Start date', 'End date', 'Tenancy', 'Agreement', 'Actions'].map((heading) => <th scope="col" key={heading} className="whitespace-nowrap px-4 py-3 font-medium first:pl-6 last:pr-6">{heading}</th>)}</tr></thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">{data.data.map((record) => <tr key={record.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
          <td className="py-4 pl-6 pr-4"><div className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200" aria-hidden="true">{record.tenant.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('')}</span><div className="min-w-0"><button className="text-left font-medium text-zinc-900 hover:underline focus-visible:ring-2 focus-visible:ring-emerald-700 dark:text-zinc-100" onClick={() => setSelected({ record, view: 'tenant' })}>{record.tenant.fullName}</button>{record.tenant.email && <p className={`mt-0.5 text-xs ${mutedClass}`}>{record.tenant.email}</p>}{record.tenant.phone && <p className={`mt-0.5 text-xs ${mutedClass}`}>{record.tenant.phone}</p>}</div></div></td>
          <td className="whitespace-nowrap px-4 py-4 tabular-nums"><span className="font-medium">{money(record.rentAmount)}</span>{record.rentPeriod && <p className={`mt-0.5 text-xs ${mutedClass}`}>{humanize(record.rentPeriod)}</p>}</td>
          <td className="whitespace-nowrap px-4 py-4 tabular-nums">{money(record.cautionDeposit)}</td>
          <td className="whitespace-nowrap px-4 py-4 text-xs">{date(record.startDate)}</td><td className="whitespace-nowrap px-4 py-4 text-xs">{date(record.endDate)}</td>
          <td className="px-4 py-4"><StateBadge tone={record.tenancyStatus === 'active' ? 'green' : record.tenancyStatus === 'pending' ? 'amber' : 'neutral'}>{humanize(record.tenancyStatus)}</StateBadge></td>
          <td className="px-4 py-4 text-xs">{humanize(record.status)}</td>
          <td className="px-4 py-4"><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={copyText('workflow.actions', { value: record.tenant.fullName })}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setSelected({ record, view: 'tenant' })}>View tenant</DropdownMenuItem><DropdownMenuItem onSelect={() => setSelected({ record, view: 'tenancy' })}>View tenancy details</DropdownMenuItem><DropdownMenuItem onSelect={() => setSelected({ record, view: 'agreement' })}>{copyText('dashboard.viewAgreement')}</DropdownMenuItem>{unit.canManage && <DropdownMenuItem onSelect={() => setSelected({ record, view: 'payments' })}>View payment history</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => setSelected({ record, view: 'moves' })}>View move-in / move-out records</DropdownMenuItem>
          </DropdownMenuContent></DropdownMenu></td>
        </tr>)}</tbody>
      </table></div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 px-4 py-3 text-xs sm:px-6 dark:border-zinc-800"><p className={mutedClass} role="status">{(data.pagination.page - 1) * data.pagination.pageSize + 1}–{Math.min(data.pagination.page * data.pagination.pageSize, data.pagination.total)} of {data.pagination.total} records{isFetching ? ' · Updating…' : ''}</p><div className="flex items-center gap-2">{hasFilters && <Button size="sm" variant="ghost" onClick={clearFilters}>{copyText('common.clearFilters')}</Button>}<Button size="icon-sm" variant="outline" disabled={isFetching || data.pagination.page <= 1} aria-label={copyText('common.previousPage')} onClick={() => setPage(data.pagination.page - 1)}><ChevronLeft className="h-4 w-4" /></Button><span>{copyText('common.page')} {data.pagination.page} of {data.pagination.pages}</span><Button size="icon-sm" variant="outline" disabled={isFetching || data.pagination.page >= data.pagination.pages} aria-label={copyText('common.nextPage')} onClick={() => setPage(data.pagination.page + 1)}><ChevronRight className="h-4 w-4" /></Button></div></div>
    </> : !invalidPeriod && data ? <div className="flex items-start gap-4 px-4 py-8 sm:px-6"><div className="hidden rounded-[8px] bg-zinc-100 p-3 sm:block dark:bg-zinc-800"><Users className="h-6 w-6 text-zinc-500" /></div><div><h3 className="text-base font-semibold">{data.pagination.allCount ? 'No tenants match your filters.' : unit.currentTenant ? 'No tenancy agreements recorded yet.' : 'No tenant records yet.'}</h3><p className={`mt-2 max-w-xl text-sm leading-6 ${mutedClass}`}>{data.pagination.allCount ? 'Try another name, status or tenancy period to find the record you need.' : unit.currentTenant ? 'The assigned tenant is shown in Overview. Their agreement history will appear here once it is recorded.' : 'This unit has no active or previous tenancy records. Once a tenancy is created, its details will appear here.'}</p><div className="mt-4 flex flex-wrap gap-2">{hasFilters ? <Button size="sm" variant="outline" onClick={clearFilters}>{copyText('common.clearFilters')}</Button> : <>{canCreate && <Button size="sm" className={actionClass} asChild><Link href={creationHref}><Plus className="mr-2 h-4 w-4" />Create Tenancy</Link></Button>}<Button size="sm" variant="outline" asChild><Link href="/dashboard/estate-manager/listings">View Available Listings<ArrowRight className="ml-2 h-4 w-4" /></Link></Button></>}</div>{canCreate && !hasFilters && <p className={`mt-3 text-xs ${mutedClass}`}>Start with a tenant application, then review and approve it to prepare the agreement.</p>}</div></div> : null}
    <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-w-2xl rounded-[12px]"><DialogHeader><DialogTitle>{selected?.view === 'tenant' ? selected.record.tenant.fullName : selected?.view === 'payments' ? copyText('workspace.paymentHistory') : selected?.view === 'moves' ? 'Move-in / move-out records' : selected?.view === 'agreement' ? 'Tenancy agreement' : 'Tenancy details'}</DialogTitle><DialogDescription>{copyText('common.unit')} {unit.unitNumber}{selected && ` · ${selected.record.tenant.fullName}`}</DialogDescription></DialogHeader>{selected && <>
      {selected.view === 'moves' ? selected.record.moveRecords?.length ? <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">{selected.record.moveRecords.map((record) => <li key={record.id} className="py-4"><dl className="grid grid-cols-2 gap-4"><Detail label="Recorded move-in">{date(record.checkedInAt)}</Detail><Detail label="Recorded move-out">{date(record.checkedOutAt)}</Detail></dl></li>)}</ul> : <p className={`py-4 text-sm ${mutedClass}`}>No move-in or move-out events have been recorded for this tenancy. Lease start and end dates do not confirm a physical handover.</p> : selected.view === 'payments' ? selected.record.transactions?.length ? <div className="max-h-96 overflow-auto"><table className="w-full text-left text-sm"><thead><tr>{['Payment', 'Date', 'Status', 'Amount'].map((title) => <th className="pb-3 pr-3 font-medium" key={title}>{title}</th>)}</tr></thead><tbody>{selected.record.transactions.map((payment) => <tr key={payment.id} className="border-t border-zinc-200 dark:border-zinc-800"><td className="py-3 pr-3">{payment.description || humanize(payment.type)}</td><td className="py-3 pr-3">{date(payment.paidAt || payment.createdAt)}</td><td className="py-3 pr-3">{humanize(payment.status)}</td><td className="py-3 tabular-nums">{money(Number(payment.amount) / 100, payment.currency || 'NGN')}</td></tr>)}</tbody></table></div> : <p className={`py-4 ${mutedClass}`}>No payment transactions are linked to this agreement yet.</p> : <dl className="grid gap-5 sm:grid-cols-2">
        {selected.view === 'tenant' ? <><Detail label={copyText('common.name')}>{selected.record.tenant.fullName}</Detail>{selected.record.tenant.email && <Detail label={copyText('common.email')}><a className="underline" href={`mailto:${selected.record.tenant.email}`}>{selected.record.tenant.email}</a></Detail>}{selected.record.tenant.phone && <Detail label={copyText('common.phone')}><a className="underline" href={`tel:${selected.record.tenant.phone}`}>{selected.record.tenant.phone}</a></Detail>}<Detail label={copyText('workflow.tenancy')}>{humanize(selected.record.tenancyStatus)}</Detail></> : <><Detail label={copyText('navigation.rent')}>{money(selected.record.rentAmount)}{selected.record.rentPeriod && ` · ${humanize(selected.record.rentPeriod)}`}</Detail><Detail label={copyText('workflow.deposit')}>{money(selected.record.cautionDeposit)}</Detail><Detail label="Tenancy start">{date(selected.record.startDate)}</Detail><Detail label="Tenancy end">{date(selected.record.endDate)}</Detail><Detail label={copyText('workflow.tenancy')}>{humanize(selected.record.tenancyStatus)}</Detail><Detail label="Agreement status">{humanize(selected.record.status)}</Detail><Detail label="Landlord signed">{date(selected.record.landlordSignedAt)}</Detail><Detail label="Tenant signed">{date(selected.record.tenantSignedAt)}</Detail></>}
      </dl>}
      {selected.view === 'agreement' && <div className="mt-5 border-t border-zinc-200 pt-4 dark:border-zinc-800">{selected.record.pdfUrl ? <Button size="sm" variant="outline" asChild><a href={selected.record.pdfUrl} target="_blank" rel="noreferrer"><FileText className="mr-2 h-4 w-4" />Open agreement document</a></Button> : <p className={`text-sm ${mutedClass}`}>No agreement document has been attached yet.</p>}</div>}
    </>}</DialogContent></Dialog>
  </section>;
}
